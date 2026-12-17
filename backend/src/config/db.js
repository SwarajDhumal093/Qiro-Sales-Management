const { Pool } = require("pg");
const bcrypt = require("bcrypt");
const { supabase, supabaseUrl, hasServiceRoleKey, isSupabaseConfigured } = require("./supabase");
require("dotenv").config({ quiet: true });

const rawDbUrl = String(process.env.DATABASE_URL || "").trim();
const hasDirectPg = /^postgres(ql)?:\/\//i.test(rawDbUrl) && !rawDbUrl.includes("[YOUR-PROJECT-REF]");

function formatPgLiteral(value, numericHint = false) {
    if (value === null || value === undefined) return "NULL";
    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
    if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
    if (value instanceof Date) return `'${value.toISOString().replace(/'/g, "''")}'`;
    if (typeof value === "object") {
        return `'${JSON.stringify(value).replace(/\0/g, "").replace(/'/g, "''")}'`;
    }
    const str = String(value).replace(/\0/g, "");
    if (numericHint && /^\d+$/.test(str)) return str;
    return `'${str.replace(/'/g, "''")}'`;
}

function formatSqlWithParams(sql, params = []) {
    if (!params || params.length === 0) return sql;
    let out = "";
    let i = 0;
    const len = sql.length;

    while (i < len) {
        const ch = sql[i];

        // Single-quoted literal
        if (ch === "'") {
            let j = i + 1;
            while (j < len) {
                if (sql[j] === "'" && sql[j + 1] === "'") {
                    j += 2;
                    continue;
                }
                if (sql[j] === "'") {
                    j += 1;
                    break;
                }
                j += 1;
            }
            out += sql.slice(i, j);
            i = j;
            continue;
        }

        // Double-quoted identifier
        if (ch === '"') {
            let j = i + 1;
            while (j < len) {
                if (sql[j] === '"' && sql[j + 1] === '"') {
                    j += 2;
                    continue;
                }
                if (sql[j] === '"') {
                    j += 1;
                    break;
                }
                j += 1;
            }
            out += sql.slice(i, j);
            i = j;
            continue;
        }

        // Dollar-quoted string ($tag$...$tag$)
        if (ch === "$") {
            const dollarTag = sql.slice(i).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
            if (dollarTag) {
                const tag = dollarTag[0];
                const endIdx = sql.indexOf(tag, i + tag.length);
                if (endIdx !== -1) {
                    out += sql.slice(i, endIdx + tag.length);
                    i = endIdx + tag.length;
                    continue;
                }
            }

            const paramMatch = sql.slice(i).match(/^\$(\d+)/);
            if (paramMatch) {
                const idx = Number(paramMatch[1]) - 1;
                const recent = out.slice(-16).toUpperCase();
                const numericHint = /\b(LIMIT|OFFSET)\s+$/.test(recent);
                out += formatPgLiteral(params[idx], numericHint);
                i += paramMatch[0].length;
                continue;
            }
        }

        out += ch;
        i += 1;
    }

    return out;
}

async function runSupabaseSql(sql, params = []) {
    if (!supabase || !hasServiceRoleKey) {
        throw new Error(
            "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env."
        );
    }

    const trimmed = String(sql || "").trim();
    if (/^(BEGIN|COMMIT|ROLLBACK)\b/i.test(trimmed)) {
        return { rows: [], rowCount: 0 };
    }

    const renderedSql = formatSqlWithParams(trimmed, params);
    const { data, error } = await supabase.rpc("qiro_exec_sql", { sql_text: renderedSql });
    if (error) {
        const err = new Error(error.message || "Supabase SQL RPC failed");
        err.code = error.code;
        err.details = error.details;
        throw err;
    }

    const rows = Array.isArray(data?.rows) ? data.rows : [];
    const rowCount = Number.isFinite(Number(data?.rowCount)) ? Number(data.rowCount) : rows.length;
    return { rows, rowCount };
}

let pgPool = null;
if (hasDirectPg) {
    pgPool = new Pool({
        connectionString: rawDbUrl,
        ssl: process.env.DATABASE_SSL === "false"
            ? false
            : { rejectUnauthorized: false },
        max: Number(process.env.DB_POOL_MAX || 5),
        idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS || 30000),
        connectionTimeoutMillis: Number(process.env.DB_CONNECTION_TIMEOUT_MS || 20000),
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000
    });

    pgPool.on("connect", () => {
        console.log("Connected to PostgreSQL");
    });

    pgPool.on("error", (err) => {
        console.error("Unexpected PostgreSQL error:", err);
    });
}

const usingSupabaseRest = !hasDirectPg;

const pool = usingSupabaseRest
    ? {
        query: (sql, params) => runSupabaseSql(sql, params),
        connect: async () => ({
            query: (sql, params) => runSupabaseSql(sql, params),
            release: () => {}
        }),
        end: async () => {}
    }
    : pgPool;

module.exports = pool;

const initCoreSchema = async () => {
    if (usingSupabaseRest) {
        if (!isSupabaseConfigured || !hasServiceRoleKey) {
            console.error(
                "\n[Supabase Config Error] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend/.env.\n" +
                "Get both from Supabase Dashboard -> Project Settings -> API.\n"
            );
            throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in backend/.env");
        }

        const { data: rpcCheckData, error: rpcCheckError } = await supabase.rpc("qiro_exec_sql", {
            sql_text: "SELECT id FROM roles LIMIT 1"
        });
        if (rpcCheckError) {
            console.error(
                `\n[Supabase Schema Error] Could not query 'roles' via qiro_exec_sql at ${supabaseUrl}: ${rpcCheckError.message}\n` +
                "Please open Supabase Dashboard -> SQL Editor, paste backend/database/supabase_schema.sql, and click Run.\n"
            );
            throw new Error(`Supabase schema not initialized: ${rpcCheckError.message}`);
        }
        if (!Array.isArray(rpcCheckData?.rows) || rpcCheckData.rows.length === 0) {
            throw new Error("Supabase 'roles' table is empty. Run backend/database/supabase_schema.sql in Supabase SQL Editor.");
        }

        console.log(`Connected to Supabase API (${supabaseUrl})`);
    } else {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS roles (
                id SERIAL PRIMARY KEY,
                name VARCHAR(40) NOT NULL UNIQUE,
                description TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            INSERT INTO roles (name, description) VALUES
                ('ADMIN', 'System administrator with full access'),
                ('SALES_PERSON', 'Sales executive managing assigned leads and revenue'),
                ('SALES_MANAGER', 'Sales manager overseeing team pipeline'),
                ('CUSTOMER', 'Customer portal account')
            ON CONFLICT (name) DO NOTHING;
        `);
    }

    const userCount = await pool.query(`SELECT COUNT(*)::INTEGER AS total FROM users`);
    if ((userCount.rows[0]?.total || 0) === 0) {
        const adminRole = await pool.query(`SELECT id FROM roles WHERE name = 'ADMIN' LIMIT 1`);
        if (adminRole.rows.length > 0) {
            const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD || "Admin@123";
            const hash = await bcrypt.hash(adminPassword, 10);
            await pool.query(
                `INSERT INTO users (name, email, username, password_hash, role_id, status)
                 VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
                 ON CONFLICT DO NOTHING`,
                ["Qiro Admin", process.env.DEFAULT_ADMIN_EMAIL || "admin@qiro.in", "admin", hash, adminRole.rows[0].id]
            );
            console.log("Seeded default ADMIN user (admin@qiro.in / username: admin)");
        }
    }

    const salesCount = await pool.query(
        `SELECT COUNT(*)::INTEGER AS total
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE r.name = 'SALES_PERSON'`
    );
    if ((salesCount.rows[0]?.total || 0) === 0) {
        const salesRole = await pool.query(`SELECT id FROM roles WHERE name = 'SALES_PERSON' LIMIT 1`);
        if (salesRole.rows.length > 0) {
            const salesRoleId = salesRole.rows[0].id;
            const salesPasswordHash = await bcrypt.hash(process.env.DEFAULT_SALES_PASSWORD || "Sales@123", 10);
            const now = new Date();
            const year = now.getFullYear();
            const month = now.getMonth() + 1;
            const pad = (n) => String(n).padStart(2, "0");
            const lastDay = new Date(year, month, 0).getDate();
            const startDate = `${year}-${pad(month)}-01`;
            const endDate = `${year}-${pad(month)}-${pad(lastDay)}`;

            const defaultReps = [
                { name: "Aarav Menon", email: "aarav@qiro.in", username: "aarav", phone: "+91 98201 11001", target: 500000, incentive: 5, basic: 45000 },
                { name: "Divya Nair", email: "divya@qiro.in", username: "divya", phone: "+91 98201 11002", target: 400000, incentive: 6, basic: 40000 },
                { name: "Rohan Kulkarni", email: "rohan@qiro.in", username: "rohan", phone: "+91 98201 11003", target: 350000, incentive: 5, basic: 38000 }
            ];

            for (const rep of defaultReps) {
                const inserted = await pool.query(
                    `INSERT INTO users (name, email, username, phone, password_hash, role_id, status)
                     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
                     ON CONFLICT DO NOTHING
                     RETURNING id`,
                    [rep.name, rep.email, rep.username, rep.phone, salesPasswordHash, salesRoleId]
                );
                const repId = inserted.rows[0]?.id;
                if (repId) {
                    await pool.query(
                        `INSERT INTO salary_profiles
                            (user_id, basic_salary, allowances, deductions, target_amount, incentive_percent, target_month, target_year, target_start_date, target_end_date)
                         VALUES ($1, $2, 5000, 2000, $3, $4, $5, $6, $7, $8)
                         ON CONFLICT (user_id) DO NOTHING`,
                        [repId, rep.basic, rep.target, rep.incentive, month, year, startDate, endDate]
                    );
                }
            }
            console.log("Seeded 3 default SALES_PERSON accounts (aarav, divya, rohan / password: Sales@123)");
        }
    }
};

module.exports.initCoreSchema = initCoreSchema;

const initSalarySchema = async () => {
    if (usingSupabaseRest) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS salary_profiles (
            user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            basic_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
            allowances NUMERIC(12,2) NOT NULL DEFAULT 0,
            deductions NUMERIC(12,2) NOT NULL DEFAULT 0,
            bonus NUMERIC(12,2) NOT NULL DEFAULT 0,
            incentive NUMERIC(12,2) NOT NULL DEFAULT 0,
            incentive_percent NUMERIC(5,2) NOT NULL DEFAULT 5,
            working_days INTEGER NOT NULL DEFAULT 26,
            present_days INTEGER NOT NULL DEFAULT 26,
            paid_leave INTEGER NOT NULL DEFAULT 0,
            target_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
            target_period VARCHAR(10) NOT NULL DEFAULT 'MONTHLY' CHECK (target_period IN ('MONTHLY', 'WEEKLY')),
            target_month INTEGER NOT NULL DEFAULT 1,
            target_year INTEGER NOT NULL DEFAULT 2026,
            target_week_start DATE,
            target_start_date DATE,
            target_end_date DATE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        ALTER TABLE salary_profiles DROP CONSTRAINT IF EXISTS salary_profiles_target_month_check;
        ALTER TABLE salary_profiles ADD COLUMN IF NOT EXISTS target_period VARCHAR(10) NOT NULL DEFAULT 'MONTHLY';
        ALTER TABLE salary_profiles ADD COLUMN IF NOT EXISTS target_week_start DATE;
        ALTER TABLE salary_profiles ADD COLUMN IF NOT EXISTS incentive_percent NUMERIC(5,2) NOT NULL DEFAULT 5;
        ALTER TABLE salary_profiles ADD COLUMN IF NOT EXISTS target_start_date DATE;
        ALTER TABLE salary_profiles ADD COLUMN IF NOT EXISTS target_end_date DATE;
    `);
};

module.exports.initSalarySchema = initSalarySchema;

const initSalespersonDashboardSchema = async () => {
    if (usingSupabaseRest) return;
    await pool.query(`
        ALTER TABLE leads
            ADD COLUMN IF NOT EXISTS temperature VARCHAR(10),
            ADD COLUMN IF NOT EXISTS engagement_status VARCHAR(20) NOT NULL DEFAULT 'LEAD_PROGRESS',
            ADD COLUMN IF NOT EXISTS first_call_notes TEXT,
            ADD COLUMN IF NOT EXISTS middleman_name VARCHAR(255),
            ADD COLUMN IF NOT EXISTS whatsapp VARCHAR(50),
            ADD COLUMN IF NOT EXISTS website TEXT,
            ADD COLUMN IF NOT EXISTS amount NUMERIC(15, 2);
        ALTER TABLE quotations
            ADD COLUMN IF NOT EXISTS sent_at TIMESTAMP WITH TIME ZONE;
    `);
};

module.exports.initSalespersonDashboardSchema = initSalespersonDashboardSchema;

const initQuotationSchema = async () => {
    if (usingSupabaseRest) return;
    await pool.query(`
        ALTER TABLE quotations ADD COLUMN IF NOT EXISTS gst_mode VARCHAR(10) NOT NULL DEFAULT 'EXCLUSIVE';
        ALTER TABLE quotations ADD COLUMN IF NOT EXISTS is_invoice BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE quotations ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(50);
        ALTER TABLE quotations ADD COLUMN IF NOT EXISTS invoice_date TIMESTAMP;
        ALTER TABLE quotations ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP;
        ALTER TABLE quotations ADD COLUMN IF NOT EXISTS converted_sale_id INTEGER;
    `);
};

module.exports.initQuotationSchema = initQuotationSchema;

const initSalesGstSchema = async () => {
    if (usingSupabaseRest) return;
    await pool.query(`
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS gst_mode VARCHAR(10) NOT NULL DEFAULT 'EXCLUSIVE';
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18;
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0;
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0;
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS quotation_id INTEGER;
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0;
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS balance_due NUMERIC(12,2) NOT NULL DEFAULT 0;
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS signature_image TEXT;
        ALTER TABLE sales ADD COLUMN IF NOT EXISTS stamp_image TEXT;
    `);
};

module.exports.initSalesGstSchema = initSalesGstSchema;

const initTimezoneSchema = async () => {};
module.exports.initTimezoneSchema = initTimezoneSchema;

let staffRequestSchemaPromise = null;
const ensureStaffRegistrationColumns = async () => {
    if (!staffRequestSchemaPromise) {
        staffRequestSchemaPromise = (async () => {
            await pool.query(`
                ALTER TABLE staff_registration_requests
                    ADD COLUMN IF NOT EXISTS email VARCHAR(255),
                    ADD COLUMN IF NOT EXISTS password_hash TEXT;
                ALTER TABLE staff_registration_requests DROP CONSTRAINT IF EXISTS staff_registration_requests_role_check;
                ALTER TABLE staff_registration_requests
                    ADD CONSTRAINT staff_registration_requests_role_check CHECK (role IN ('SALES_PERSON', 'ADMIN'));
            `);
        })().catch((err) => {
            staffRequestSchemaPromise = null;
            throw err;
        });
    }
    return staffRequestSchemaPromise;
};

const initStaffRegistrationSchema = async () => {
    await ensureStaffRegistrationColumns();
    if (usingSupabaseRest) return;
    await pool.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(32);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(32);
        ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
    `);
};

pool.ensureStaffRegistrationColumns = ensureStaffRegistrationColumns;
module.exports.initStaffRegistrationSchema = initStaffRegistrationSchema;
module.exports.ensureStaffRegistrationColumns = ensureStaffRegistrationColumns;

const initLeadPipelineSchema = async () => {
    if (usingSupabaseRest) return;
    await pool.query(`
        ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_status_check;
        ALTER TABLE leads ALTER COLUMN status TYPE VARCHAR(32);
    `);
};

module.exports.initLeadPipelineSchema = initLeadPipelineSchema;

const initProformaSchema = async () => {
    if (usingSupabaseRest) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS proforma_invoices (
            id SERIAL PRIMARY KEY,
            proforma_number VARCHAR(60) NOT NULL UNIQUE,
            quotation_id INTEGER REFERENCES quotations(id) ON DELETE SET NULL,
            lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
            customer_name VARCHAR(255) NOT NULL,
            customer_company VARCHAR(255),
            customer_email VARCHAR(255),
            customer_phone VARCHAR(60),
            billing_city VARCHAR(160),
            project_title VARCHAR(255),
            gst_mode VARCHAR(15) NOT NULL DEFAULT 'EXCLUSIVE',
            gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
            billing_percent NUMERIC(5,2) NOT NULL DEFAULT 100,
            subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
            discount NUMERIC(14,2) NOT NULL DEFAULT 0,
            tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
            total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
            payable_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            payment_terms TEXT,
            notes TEXT,
            status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
            due_date DATE,
            created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
            assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);
};

module.exports.initProformaSchema = initProformaSchema;
