const { createClient } = require("@supabase/supabase-js");
require("dotenv").config({ quiet: true });

function normalizeSupabaseUrl(raw) {
    const val = String(raw || "").trim();
    if (!val) return "";
    try {
        const parsed = new URL(val);
        return `${parsed.protocol}//${parsed.host}`;
    } catch {
        return val.replace(/\/+$/, "");
    }
}

const supabaseUrl = normalizeSupabaseUrl(
    process.env.SUPABASE_URL ||
    (/^https?:\/\//i.test(process.env.DATABASE_URL || "") ? process.env.DATABASE_URL : "")
);
const supabaseServiceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const supabaseAnonKey = String(process.env.SUPABASE_ANON_KEY || "").trim();
const activeKey = supabaseServiceKey || supabaseAnonKey;

const isSupabaseConfigured = Boolean(
    supabaseUrl &&
    activeKey &&
    !supabaseUrl.includes("your-project-ref") &&
    !activeKey.includes("your_")
);

const supabase = isSupabaseConfigured
    ? createClient(supabaseUrl, activeKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    })
    : null;

module.exports = {
    supabase,
    supabaseUrl,
    hasServiceRoleKey: Boolean(supabaseServiceKey && !supabaseServiceKey.includes("your_")),
    isSupabaseConfigured
};
