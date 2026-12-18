const pool = require("../config/db");
const { prepareLeadLocations, enrichStoredLeadLocations } = require("../services/leadLocation");
const ENGAGEMENT_STATUSES = ["LEAD_PROGRESS", "QUOTED", "INTERESTED", "LEAST_INTERESTED", "NOT_INTERESTED", "NOT_CONNECTED"];
const LEAD_TEMPERATURES = ["HOT", "WARM", "COLD"];
const isSelfAssignedRole = (role) =>
    ["SALES_PERSON", "SALES_MANAGER"].includes(String(role ?? "").toUpperCase());

let hasLeadDesignationColumnCache = null;
let leadExtraColumnsReady = false;

const ensureLeadExtraColumns = async () => {
    if (leadExtraColumnsReady) return;

    await pool.query(`
        ALTER TABLE leads
        ADD COLUMN IF NOT EXISTS whatsapp VARCHAR(50),
        ADD COLUMN IF NOT EXISTS website TEXT,
        ADD COLUMN IF NOT EXISTS amount NUMERIC(15, 2),
        ADD COLUMN IF NOT EXISTS first_call_notes TEXT,
        ADD COLUMN IF NOT EXISTS middleman_name VARCHAR(255)
    `);
    leadExtraColumnsReady = true;
};

const hasLeadDesignationColumn = async () => {
    if (hasLeadDesignationColumnCache !== null) {
        return hasLeadDesignationColumnCache;
    }

    try {
        const result = await pool.query(
            `SELECT 1
             FROM information_schema.columns
             WHERE table_schema = 'public'
             AND table_name = 'leads'
             AND column_name = 'designation'
             LIMIT 1`
        );

        hasLeadDesignationColumnCache = result.rows.length > 0;
        return hasLeadDesignationColumnCache;
    } catch (error) {
        hasLeadDesignationColumnCache = false;
        return hasLeadDesignationColumnCache;
    }
};

// CREATE LEAD
const createLead = async (req, res) => {
    try {
        await ensureLeadExtraColumns();
        const {
            first_name,
            last_name,
            email,
            phone,
            whatsapp,
            company,
            website,
            designation,
            amount,
            source_id,
            status,
            engagement_status,
            temperature,
            assigned_to,
            notes,
            full_name,
            first_call_notes,
            middleman_name,
            contact_status
        } = req.body;

        const nameParts = String(full_name ?? "").trim().split(/\s+/).filter(Boolean);
        const firstName = first_name?.trim() || nameParts.shift();
        const lastName = last_name?.trim() || nameParts.join(" ") || null;
        const leadAmount = amount === undefined || amount === "" ? null : Number(amount);
        const engagementStatus = String(engagement_status || "LEAD_PROGRESS").toUpperCase().replace(/\s+/g, "_");
        const leadTemperature = temperature && String(temperature).toUpperCase() !== "AUTO"
            ? String(temperature).toUpperCase()
            : null;
        const finalAssignedTo = isSelfAssignedRole(req.user.role)
            ? req.user.id
            : String(req.user.role).toUpperCase() === "ADMIN"
                ? assigned_to || null
                : null;
        if (!ENGAGEMENT_STATUSES.includes(engagementStatus)) {
            return res.status(400).json({ success: false, message: "Invalid lead engagement status" });
        }
        if (leadTemperature && !LEAD_TEMPERATURES.includes(leadTemperature)) {
            return res.status(400).json({ success: false, message: "Temperature must be Hot, Warm or Cold" });
        }
        if (leadAmount !== null && (!Number.isFinite(leadAmount) || leadAmount < 0)) {
            return res.status(400).json({
                success: false,
                message: "Amount must be a valid non-negative number"
            });
        }

        if (!firstName) {
            return res.status(400).json({
                success: false,
                message: "First name is required"
            });
        }

        // Validate source
        if (source_id) {
            const sourceResult = await pool.query(
                `SELECT id, name
                 FROM lead_sources
                 WHERE id = $1
                 AND is_active = TRUE`,
                [source_id]
            );

            if (sourceResult.rows.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid or inactive lead source"
                });
            }
            if (/^(middleman|referral)$/i.test(String(sourceResult.rows[0].name ?? "").trim()) && !middleman_name?.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Middleman name is required for this source"
                });
            }
        }

        // Validate assigned user
        if (finalAssignedTo) {
            const userResult = await pool.query(
                `SELECT u.id
                 FROM users u
                 JOIN roles r ON u.role_id = r.id
                 WHERE u.id = $1
                 AND u.status = 'ACTIVE'
                 AND r.name IN ('SALES_PERSON', 'SALES_MANAGER')`,
                [finalAssignedTo]
            );

            if (userResult.rows.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid assigned user"
                });
            }
        }

        const {client, salesperson} = await prepareLeadLocations(req.body, req.user);
        const hasDesignationColumn = await hasLeadDesignationColumn();

        const result = hasDesignationColumn
            ? await pool.query(
                `INSERT INTO leads (
                    first_name,
                    last_name,
                    email,
                    phone,
                    whatsapp,
                    company,
                    website,
                    designation,
                    amount,
                    source_id,
                    status,
                    engagement_status,
                    temperature,
                    assigned_to,
                    notes,
                    first_call_notes,
                    middleman_name,
                    contact_status, client_location, salesperson_location
                )
                VALUES (
                    $1, $2, $3, $4, $5, $6, $7,
                    $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb, $20::jsonb
                )
                RETURNING *`,
                [
                    firstName,
                    lastName,
                    email?.trim().toLowerCase() || null,
                    phone?.trim() || null,
                    whatsapp?.trim() || null,
                    company?.trim() || null,
                    website?.trim() || "No",
                    designation?.trim() || null,
                    leadAmount,
                    source_id || null,
                    status || "NEW",
                    engagementStatus,
                    leadTemperature,
                    finalAssignedTo,
                    notes?.trim() || null,
                    first_call_notes?.trim() || null,
                    middleman_name?.trim() || null,
                    String(contact_status || "New").trim().slice(0, 120),
                    client ? JSON.stringify(client) : null, salesperson ? JSON.stringify(salesperson) : null
                ]
            )
            : await pool.query(
                `INSERT INTO leads (
                    first_name,
                    last_name,
                    email,
                    phone,
                    whatsapp,
                    company,
                    website,
                    amount,
                    source_id,
                    status,
                    engagement_status,
                    temperature,
                    assigned_to,
                    notes,
                    first_call_notes,
                    middleman_name,
                    contact_status, client_location, salesperson_location
                )
                VALUES (
                    $1, $2, $3, $4, $5, $6, $7,
                    $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18::jsonb, $19::jsonb
                )
                RETURNING *`,
                [
                    firstName,
                    lastName,
                    email?.trim().toLowerCase() || null,
                    phone?.trim() || null,
                    whatsapp?.trim() || null,
                    company?.trim() || null,
                    website?.trim() || "No",
                    leadAmount,
                    source_id || null,
                    status || "NEW",
                    engagementStatus,
                    leadTemperature,
                    finalAssignedTo,
                    notes?.trim() || null,
                    first_call_notes?.trim() || null,
                    middleman_name?.trim() || null,
                    String(contact_status || "New").trim().slice(0, 120),
                    client ? JSON.stringify(client) : null, salesperson ? JSON.stringify(salesperson) : null
                ]
            );

        const createdLead = result.rows[0];
        if (createdLead?.assigned_to) {
            const leadDisplay = [createdLead.first_name, createdLead.last_name].filter(Boolean).join(" ").trim() || createdLead.company || `Lead #${createdLead.id}`;
            await pool.query(
                `INSERT INTO notifications (user_id, title, message, notification_type, related_id, related_type)
                 VALUES ($1, $2, $3, 'LEAD_ASSIGNED', $4, 'LEAD')`,
                [
                    createdLead.assigned_to,
                    "New Lead Assigned",
                    `${leadDisplay}${createdLead.company ? ` (${createdLead.company})` : ""} has been assigned to you.`,
                    createdLead.id
                ]
            ).catch((err) => console.warn("Notification insert skipped:", err.message));
        }

        return res.status(201).json({
            success: true,
            message: "Lead created successfully",
            data: {
                lead: createdLead
            }
        });

    } catch (error) {
        console.error("Create lead error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// GET ALL LEADS
const getLeads = async (req, res) => {
    try {
        const {
            search = "",
            status,
            source_id,
            assigned_to,
            date_order = "desc",
            page = 1,
            limit = 10
        } = req.query;

        const pageNumber = Math.max(parseInt(page) || 1, 1);
        const limitNumber = Math.min(
            Math.max(parseInt(limit) || 10, 1),
            100
        );

        const offset = (pageNumber - 1) * limitNumber;

        const values = [];
        const conditions = [];

                // Sales roles only see leads assigned to their own account.
                if (isSelfAssignedRole(req.user.role)) {
            values.push(req.user.id);
            conditions.push(`l.assigned_to = $${values.length}`);
        }

        if (search.trim()) {
            values.push(`%${search.trim()}%`);

            conditions.push(`
                (
                    l.first_name ILIKE $${values.length}
                    OR l.last_name ILIKE $${values.length}
                    OR l.email ILIKE $${values.length}
                    OR l.phone ILIKE $${values.length}
                    OR l.company ILIKE $${values.length}
                )
            `);
        }

        if (status) {
            values.push(status.toUpperCase());
            conditions.push(`l.status = $${values.length}`);
        }

        if (source_id) {
            values.push(source_id);
            conditions.push(`l.source_id = $${values.length}`);
        }

        if (assigned_to) {
            values.push(assigned_to);
            conditions.push(`l.assigned_to = $${values.length}`);
        }

        const whereClause =
            conditions.length > 0
                ? `WHERE ${conditions.join(" AND ")}`
                : "";

        const dateDirection = date_order.toLowerCase() === "asc" ? "ASC" : "DESC";

        const countResult = await pool.query(
            `
            SELECT COUNT(*)::INTEGER AS total
            FROM leads l
            ${whereClause}
            `,
            values
        );

        const total = countResult.rows[0].total;

        values.push(limitNumber);
        const limitPosition = values.length;

        values.push(offset);
        const offsetPosition = values.length;

        const hasDesignationColumn = await hasLeadDesignationColumn();
        const designationSelect = hasDesignationColumn
            ? "l.designation,"
            : "NULL::TEXT AS designation,";

        const result = await pool.query(
            `
            SELECT
                l.id,
                l.first_name,
                l.last_name,
                l.email,
                l.phone,
                l.whatsapp,
                l.company,
                l.website,
                ${designationSelect}
                l.amount,
                l.status,
                l.engagement_status,
                l.temperature,
                l.notes,
                l.first_call_notes,
                l.middleman_name,
                l.contact_status,
                l.client_location,
                ${String(req.user.role).toUpperCase() === "ADMIN" ? "l.salesperson_location," : ""}
                l.created_at,
                l.updated_at,

                ls.id AS source_id,
                ls.name AS source,

                u.id AS assigned_to,
                u.name AS assigned_user

            FROM leads l

            LEFT JOIN lead_sources ls
                ON l.source_id = ls.id

            LEFT JOIN users u
                ON l.assigned_to = u.id

            ${whereClause}

            ORDER BY l.created_at ${dateDirection}

            LIMIT $${limitPosition}
            OFFSET $${offsetPosition}
            `,
            values
        );

        return res.status(200).json({
            success: true,
            message: "Leads fetched successfully",
            data: {
                leads: result.rows,
                pagination: {
                    page: pageNumber,
                    limit: limitNumber,
                    total,
                    totalPages: Math.ceil(total / limitNumber)
                }
            }
        });

    } catch (error) {
        console.error("Get leads error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// GET SINGLE LEAD
const getLeadById = async (req, res) => {
    try {
        const { id } = req.params;

        const hasDesignationColumn = await hasLeadDesignationColumn();
        const designationSelect = hasDesignationColumn
            ? "l.designation,"
            : "NULL::TEXT AS designation,";

        let query = `
            SELECT
                l.id,
                l.first_name,
                l.last_name,
                l.email,
                l.phone,
                l.whatsapp,
                l.company,
                l.website,
                ${designationSelect}
                l.amount,
                l.status,
                l.engagement_status,
                l.temperature,
                l.notes,
                l.first_call_notes,
                l.middleman_name,
                l.contact_status,
                l.client_location,
                l.salesperson_location,
                l.created_at,
                l.updated_at,

                ls.id AS source_id,
                ls.name AS source,

                u.id AS assigned_to,
                u.name AS assigned_user

            FROM leads l

            LEFT JOIN lead_sources ls
                ON l.source_id = ls.id

            LEFT JOIN users u
                ON l.assigned_to = u.id

            WHERE l.id = $1
        `;

        const values = [id];

        // Sales roles can only access their assigned leads.
        if (isSelfAssignedRole(req.user.role)) {
            query += ` AND l.assigned_to = $2`;
            values.push(req.user.id);
        }

        const result = await pool.query(query, values);

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Lead not found"
            });
        }

        await enrichStoredLeadLocations(result.rows[0], pool);

        if (String(req.user.role).toUpperCase() !== "ADMIN" && String(result.rows[0].salesperson_location?.captured_by) !== String(req.user.id)) {
            delete result.rows[0].salesperson_location;
        }
        return res.status(200).json({
            success: true,
            message: "Lead fetched successfully",
            data: {
                lead: result.rows[0]
            }
        });

    } catch (error) {
        console.error("Get lead error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// UPDATE LEAD
const updateLead = async (req, res) => {
    try {
        await ensureLeadExtraColumns();
        const { id } = req.params;

        if (isSelfAssignedRole(req.user.role)) {
            const accessCheck = await pool.query(
                `SELECT id
                FROM leads
                WHERE id = $1
                AND assigned_to = $2`,
                [id, req.user.id]
            );

            if (accessCheck.rows.length === 0) {
                return res.status(403).json({
                    success: false,
                    message: "You can only update leads assigned to you"
                });
            }
        }

        const {
            first_name,
            last_name,
            email,
            phone,
            whatsapp,
            company,
            website,
            designation,
            amount,
            source_id,
            engagement_status,
            temperature,
            notes,
            full_name,
            first_call_notes,
            middleman_name,
            contact_status
        } = req.body;

        const nameParts = String(full_name ?? "").trim().split(/\s+/).filter(Boolean);
        const firstName = first_name?.trim() || nameParts.shift();
        const lastName = last_name?.trim() || nameParts.join(" ") || null;
        const leadAmount = amount === undefined || amount === "" ? null : Number(amount);
        if (leadAmount !== null && (!Number.isFinite(leadAmount) || leadAmount < 0)) {
            return res.status(400).json({
                success: false,
                message: "Amount must be a valid non-negative number"
            });
        }

        const existingLead = await pool.query(
            `SELECT id, engagement_status, temperature FROM leads WHERE id = $1`,
            [id]
        );

        if (existingLead.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Lead not found"
            });
        }

        const engagementStatus = String(
            engagement_status ?? existingLead.rows[0].engagement_status ?? "LEAD_PROGRESS"
        ).toUpperCase().replace(/\s+/g, "_");
        const leadTemperature = temperature === undefined
            ? existingLead.rows[0].temperature
            : (temperature && String(temperature).toUpperCase() !== "AUTO"
                ? String(temperature).toUpperCase()
                : null);
        if (!ENGAGEMENT_STATUSES.includes(engagementStatus)) {
            return res.status(400).json({ success: false, message: "Invalid lead engagement status" });
        }
        if (leadTemperature && !LEAD_TEMPERATURES.includes(leadTemperature)) {
            return res.status(400).json({ success: false, message: "Temperature must be Hot, Warm or Cold" });
        }

        if (!firstName) {
            return res.status(400).json({
                success: false,
                message: "First name is required"
            });
        }

        if (source_id) {
            const sourceResult = await pool.query(
                `SELECT id, name
                 FROM lead_sources
                 WHERE id = $1
                 AND is_active = TRUE`,
                [source_id]
            );

            if (sourceResult.rows.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid or inactive lead source"
                });
            }
            if (/^(middleman|referral)$/i.test(String(sourceResult.rows[0].name ?? "").trim()) && !middleman_name?.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Middleman name is required for this source"
                });
            }
        }

        const locationProvided = Object.prototype.hasOwnProperty.call(req.body,"client_location");
        const {client} = locationProvided ? await prepareLeadLocations({client_location:req.body.client_location}, req.user) : {client:null};
        const hasDesignationColumn = await hasLeadDesignationColumn();

        const result = hasDesignationColumn
            ? await pool.query(
                `UPDATE leads
                 SET
                    first_name = $1,
                    last_name = $2,
                    email = $3,
                    phone = COALESCE($4, phone),
                    whatsapp = $5,
                    company = $6,
                    website = $7,
                    designation = $8,
                    amount = COALESCE($9, amount),
                    source_id = $10,
                    notes = COALESCE($11, notes),
                    engagement_status = $12,
                    temperature = $13,
                    first_call_notes = $14,
                    middleman_name = $15,
                    contact_status = COALESCE($17, contact_status),
                    client_location = CASE WHEN $18::boolean THEN $19::jsonb ELSE client_location END,
                    updated_at = CURRENT_TIMESTAMP
                 WHERE id = $16
                 RETURNING *`,
                [
                    firstName,
                    lastName,
                    email?.trim().toLowerCase() || null,
                    phone?.trim() || null,
                    whatsapp?.trim() || null,
                    company?.trim() || null,
                    website?.trim() || "No",
                    designation?.trim() || null,
                    leadAmount,
                    source_id || null,
                    notes?.trim() || null,
                    engagementStatus,
                    leadTemperature,
                    first_call_notes?.trim() || null,
                    middleman_name?.trim() || null,
                    id,
                    contact_status == null ? null : String(contact_status).trim().slice(0, 120),
                    locationProvided, client ? JSON.stringify(client) : null
                ]
            )
            : await pool.query(
                `UPDATE leads
                 SET
                    first_name = $1,
                    last_name = $2,
                    email = $3,
                          phone = COALESCE($4, phone),
                          whatsapp = $5,
                          company = $6,
                          website = $7,
                          amount = COALESCE($8, amount),
                          source_id = $9,
                          notes = COALESCE($10, notes),
                          engagement_status = $11,
                          temperature = $12,
                          first_call_notes = $13,
                          middleman_name = $14,
                    contact_status = COALESCE($16, contact_status),
                    client_location = CASE WHEN $17::boolean THEN $18::jsonb ELSE client_location END,
                    updated_at = CURRENT_TIMESTAMP
                 WHERE id = $15
                 RETURNING *`,
                [
                          firstName,
                          lastName,
                    email?.trim().toLowerCase() || null,
                    phone?.trim() || null,
                    whatsapp?.trim() || null,
                    company?.trim() || null,
                    website?.trim() || "No",
                    leadAmount,
                    source_id || null,
                    notes?.trim() || null,
                    engagementStatus,
                    leadTemperature,
                    first_call_notes?.trim() || null,
                    middleman_name?.trim() || null,
                    id,
                    contact_status == null ? null : String(contact_status).trim().slice(0, 120),
                    locationProvided, client ? JSON.stringify(client) : null
                ]
            );

        if (String(req.user.role).toUpperCase() !== "ADMIN" && String(result.rows[0].salesperson_location?.captured_by) !== String(req.user.id)) delete result.rows[0].salesperson_location;
        return res.status(200).json({
            success: true,
            message: "Lead updated successfully",
            data: {
                lead: result.rows[0]
            }
        });

    } catch (error) {
        console.error("Update lead error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// DELETE LEAD
const deleteLead = async (req, res) => {
    try {
        const { id } = req.params;

        const conditions = ["id = $1"];
        const values = [id];

        if (isSelfAssignedRole(req.user.role)) {
            conditions.push("assigned_to = $2");
            values.push(req.user.id);
        }

        const result = await pool.query(
            `DELETE FROM leads
             WHERE ${conditions.join(" AND ")}
             RETURNING id`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Lead not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Lead deleted successfully",
            data: {
                id: result.rows[0].id
            }
        });

    } catch (error) {
        console.error("Delete lead error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// CHANGE STATUS
const updateLeadStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (isSelfAssignedRole(req.user.role)) {
            const accessCheck = await pool.query(
                `SELECT id
                FROM leads
                WHERE id = $1
                AND assigned_to = $2`,
                [id, req.user.id]
            );

            if (accessCheck.rows.length === 0) {
                return res.status(403).json({
                    success: false,
                    message: "You can only update assigned leads"
                });
            }
        }

        const allowedStatuses = [
            "NEW",
            "REFERENCED",
            "ADMIN",
            "FORWARDED",
            "IN_PROGRESS",
            "QUOTATION_SENT",
            "PO_RECEIVED",
            "ORDER_CONFIRMED",
            "DISPATCHED",
            "COMPLETED",
            "CANCELLED",
            "CONTACTED",
            "QUALIFIED",
            "PROPOSAL",
            "NEGOTIATION",
            "CONVERTED",
            "LOST"
        ];

        if (!status || !allowedStatuses.includes(status.toUpperCase())) {
            return res.status(400).json({
                success: false,
                message: "Invalid lead status"
            });
        }

        const result = await pool.query(
            `UPDATE leads
             SET
                status = $1,
                updated_at = CURRENT_TIMESTAMP
             WHERE id = $2
             RETURNING *`,
            [
                status.toUpperCase(),
                id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Lead not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Lead status updated successfully",
            data: {
                lead: (() => { const row = {...result.rows[0]}; if (String(req.user.role).toUpperCase() !== "ADMIN" && String(row.salesperson_location?.captured_by) !== String(req.user.id)) delete row.salesperson_location; return row; })()
            }
        });

    } catch (error) {
        console.error("Update lead status error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// ASSIGN / REASSIGN LEAD
const assignLead = async (req, res) => {
    try {
        const { id } = req.params;
        const { assigned_to } = req.body;

        if (!assigned_to) {
            return res.status(400).json({
                success: false,
                message: "assigned_to is required"
            });
        }

        const userResult = await pool.query(
            `SELECT u.id
             FROM users u
             JOIN roles r ON u.role_id = r.id
             WHERE u.id = $1
             AND u.status = 'ACTIVE'
             AND r.name IN ('SALES_PERSON', 'SALES_MANAGER')`,
            [assigned_to]
        );

        if (userResult.rows.length === 0) {
            return res.status(400).json({
                success: false,
                message: "User cannot be assigned leads"
            });
        }

        const result = await pool.query(
            `UPDATE leads
             SET
                assigned_to = $1,
                updated_at = CURRENT_TIMESTAMP
             WHERE id = $2
             RETURNING *`,
            [
                assigned_to,
                id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Lead not found"
            });
        }

        const assignedLead = result.rows[0];
        const leadDisplay = [assignedLead.first_name, assignedLead.last_name].filter(Boolean).join(" ").trim() || assignedLead.company || `Lead #${assignedLead.id}`;
        await pool.query(
            `INSERT INTO notifications (user_id, title, message, notification_type, related_id, related_type)
             VALUES ($1, $2, $3, 'LEAD_ASSIGNED', $4, 'LEAD')`,
            [
                assigned_to,
                "Lead Assigned to You",
                `${leadDisplay}${assignedLead.company ? ` (${assignedLead.company})` : ""} was assigned to you.`,
                assignedLead.id
            ]
        ).catch((err) => console.warn("Notification insert skipped:", err.message));

        return res.status(200).json({
            success: true,
            message: "Lead assigned successfully",
            data: {
                lead: assignedLead
            }
        });

    } catch (error) {
        console.error("Assign lead error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


module.exports = {
    createLead,
    getLeads,
    getLeadById,
    updateLead,
    deleteLead,
    updateLeadStatus,
    assignLead
};