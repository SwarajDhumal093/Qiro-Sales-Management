const pool = require("../config/db");
const { computeGstBreakdown, round2 } = require("../utils/gst");

const ALLOWED_STATUSES = ["DRAFT", "SENT", "PAID", "CANCELLED"];

async function generateProformaNumber() {
    const year = new Date().getFullYear();
    const prefix = `PI-${year}-`;
    try {
        const res = await pool.query(
            `SELECT proforma_number FROM proforma_invoices
             WHERE proforma_number LIKE $1
             ORDER BY id DESC LIMIT 1`,
            [`${prefix}%`]
        );
        if (res.rows.length === 0) return `${prefix}0001`;
        const last = Number(String(res.rows[0].proforma_number).replace(prefix, "")) || 0;
        return `${prefix}${String(last + 1).padStart(4, "0")}`;
    } catch {
        return `${prefix}${Date.now().toString().slice(-4)}`;
    }
}

const getProformas = async (req, res) => {
    try {
        const isSalesPerson = ["SALES_PERSON", "SALES_MANAGER"].includes(String(req.user.role).toUpperCase());
        const values = [];
        let whereClause = "";
        if (isSalesPerson) {
            values.push(req.user.id);
            whereClause = "WHERE (p.assigned_to = $1 OR p.created_by = $1)";
        }

        const result = await pool.query(
            `SELECT p.*,
                    q.quotation_number,
                    l.first_name AS lead_first_name,
                    l.last_name AS lead_last_name,
                    l.company AS lead_company,
                    u.name AS creator_name
             FROM proforma_invoices p
             LEFT JOIN quotations q ON q.id = p.quotation_id
             LEFT JOIN leads l ON l.id = p.lead_id
             LEFT JOIN users u ON u.id = p.created_by
             ${whereClause}
             ORDER BY p.created_at DESC, p.id DESC`,
            values
        );

        return res.status(200).json({
            success: true,
            data: result.rows
        });
    } catch (error) {
        console.error("getProformas error:", error);
        return res.status(500).json({ success: false, message: "Unable to fetch proforma invoices" });
    }
};

const createProforma = async (req, res) => {
    try {
        const {
            quotation_id,
            lead_id,
            customer_name,
            customer_company,
            customer_email,
            customer_phone,
            billing_city,
            project_title,
            gst_mode = "EXCLUSIVE",
            gst_rate = 18,
            billing_percent = 100,
            discount = 0,
            items = [],
            payment_terms,
            notes,
            due_date,
            status = "DRAFT"
        } = req.body || {};

        let resolvedLeadId = lead_id ? Number(lead_id) : null;
        let resolvedName = String(customer_name || "").trim();
        let resolvedCompany = String(customer_company || "").trim();
        let resolvedEmail = String(customer_email || "").trim();
        let resolvedPhone = String(customer_phone || "").trim();
        let resolvedCity = String(billing_city || "").trim() || "Pune, Maharashtra";
        let resolvedProject = String(project_title || "").trim();
        let resolvedItems = Array.isArray(items) ? items : [];
        let resolvedGstMode = String(gst_mode || "EXCLUSIVE").toUpperCase();
        let resolvedGstRate = Number(gst_rate ?? 18);
        let resolvedDiscount = Number(discount || 0);
        let resolvedAssignedTo = req.user?.id || null;

        if (quotation_id) {
            const qRes = await pool.query(`SELECT * FROM quotations WHERE id = $1`, [quotation_id]);
            if (qRes.rows.length === 0) {
                return res.status(404).json({ success: false, message: "Quotation not found" });
            }
            const q = qRes.rows[0];
            if (req.user.role === "SALES_PERSON" && String(q.assigned_to) !== String(req.user.id) && String(q.created_by) !== String(req.user.id)) return res.status(403).json({message:"Quotation access denied"});
            const client = q.client_details || {};
            const pricing = q.pricing_breakdown || {};
            resolvedLeadId = resolvedLeadId || q.lead_id || null;
            resolvedName = resolvedName || q.customer_name || client.name || "Valued Client";
            resolvedCompany = resolvedCompany || client.company || "";
            resolvedEmail = resolvedEmail || q.customer_email || client.email || "";
            resolvedPhone = resolvedPhone || q.whatsapp_number || client.phone || "";
            resolvedCity = billing_city || client.city || "Pune, Maharashtra";
            resolvedProject = resolvedProject || q.subject || q.product_service || q.quotation_type || "Services";
            if (resolvedItems.length === 0 && Array.isArray(q.items)) {
                resolvedItems = q.items;
            }
            resolvedGstMode = String(q.gst_mode || pricing.gst_mode || resolvedGstMode).toUpperCase();
            resolvedGstRate = Number(pricing.tax_rate ?? resolvedGstRate);
            resolvedDiscount = Number(q.discount ?? resolvedDiscount);
            resolvedAssignedTo = q.assigned_to || resolvedAssignedTo;
        } else if (resolvedLeadId) {
            const lRes = await pool.query(`SELECT * FROM leads WHERE id = $1`, [resolvedLeadId]);
            if (lRes.rows.length > 0) {
                const l = lRes.rows[0];
                if (req.user.role === "SALES_PERSON" && String(l.assigned_to) !== String(req.user.id)) return res.status(403).json({message:"Lead access denied"});
                const fullName = [l.first_name, l.last_name].filter(Boolean).join(" ").trim();
                resolvedName = resolvedName || fullName || l.company || "Client";
                resolvedCompany = resolvedCompany || l.company || "";
                resolvedEmail = resolvedEmail || l.email || "";
                resolvedPhone = resolvedPhone || l.phone || l.whatsapp || "";
                resolvedAssignedTo = l.assigned_to || resolvedAssignedTo;
            }
        }

        if (!resolvedName) {
            return res.status(400).json({ success: false, message: "Customer name is required" });
        }

        const normalizedItems = resolvedItems
            .filter((item) => item && (item.description || item.unit_price || item.total))
            .map((item, index) => {
                const quantity = Math.max(1, Number(item.quantity) || 1);
                const unitPrice = Math.max(0, Number(item.unit_price) || 0);
                const total = round2(item.total !== undefined ? Number(item.total) : quantity * unitPrice);
                return {
                    sr_no: index + 1,
                    description: String(item.description || resolvedProject || "Service"),
                    technology: String(item.technology || ""),
                    deliverables: String(item.deliverables || ""),
                    quantity,
                    unit_price: unitPrice,
                    total
                };
            });

        if (normalizedItems.length === 0) {
            return res.status(400).json({ success: false, message: "At least one line item is required" });
        }

        const subtotal = round2(normalizedItems.reduce((sum, item) => sum + Number(item.total || 0), 0));
        const breakdown = computeGstBreakdown(subtotal, resolvedDiscount, resolvedGstMode, resolvedGstRate);
        const pct = Math.min(Math.max(Number(billing_percent) || 100, 1), 100);
        const payableAmount = round2((breakdown.grand_total * pct) / 100);
        const normalizedStatus = ALLOWED_STATUSES.includes(String(status).toUpperCase())
            ? String(status).toUpperCase()
            : "DRAFT";
        const proformaNumber = await generateProformaNumber();

        const insertRes = await pool.query(
            `INSERT INTO proforma_invoices (
                proforma_number, quotation_id, lead_id, customer_name, customer_company,
                customer_email, customer_phone, billing_city, project_title,
                gst_mode, gst_rate, billing_percent, subtotal, discount, tax_amount,
                total_amount, payable_amount, items, payment_terms, notes, status,
                due_date, created_by, assigned_to
            ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24
            ) RETURNING *`,
            [
                proformaNumber,
                quotation_id ? Number(quotation_id) : null,
                resolvedLeadId,
                resolvedName,
                resolvedCompany || null,
                resolvedEmail || null,
                resolvedPhone || null,
                resolvedCity,
                resolvedProject || "Services",
                breakdown.gst_mode,
                breakdown.tax_rate,
                pct,
                subtotal,
                breakdown.discount,
                breakdown.tax_amount,
                breakdown.grand_total,
                payableAmount,
                JSON.stringify(normalizedItems),
                payment_terms?.trim() || (pct < 100 ? `${pct}% Advance Payment` : "100% Payment on Proforma"),
                notes?.trim() || null,
                normalizedStatus,
                due_date || null,
                req.user?.id || null,
                resolvedAssignedTo
            ]
        );

        if (resolvedLeadId && ["SENT", "PAID"].includes(normalizedStatus)) {
            await pool.query(
                `UPDATE leads
                 SET status = CASE
                     WHEN UPPER(status) IN ('NEW', 'REFERENCED', 'ADMIN', 'FORWARDED', 'IN_PROGRESS', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'QUOTATION_SENT', 'PO_RECEIVED') THEN 'ORDER_CONFIRMED'
                     ELSE status
                 END,
                 updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [resolvedLeadId]
            );
        }

        return res.status(201).json({
            success: true,
            message: "Proforma invoice created successfully",
            data: insertRes.rows[0]
        });
    } catch (error) {
        console.error("createProforma error:", error);
        return res.status(500).json({ success: false, message: error.message || "Unable to create proforma invoice" });
    }
};

const updateProformaStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const nextStatus = String(req.body?.status || "").toUpperCase();
        if (!ALLOWED_STATUSES.includes(nextStatus)) {
            return res.status(400).json({ success: false, message: "Invalid proforma status" });
        }

        const result = await pool.query(
            `UPDATE proforma_invoices
             SET status = $1, updated_at = CURRENT_TIMESTAMP
             WHERE id = $2 AND ($3::integer IS NULL OR assigned_to=$3 OR created_by=$3)
             RETURNING *`,
            [nextStatus, id, req.user.role === "SALES_PERSON" ? req.user.id : null]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: "Proforma invoice not found" });
        }

        if (result.rows[0].lead_id && ["SENT", "PAID"].includes(nextStatus)) {
            await pool.query(
                `UPDATE leads
                 SET status = CASE
                     WHEN UPPER(status) IN ('NEW', 'REFERENCED', 'ADMIN', 'FORWARDED', 'IN_PROGRESS', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'QUOTATION_SENT', 'PO_RECEIVED') THEN 'ORDER_CONFIRMED'
                     ELSE status
                 END,
                 updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [result.rows[0].lead_id]
            );
        }

        return res.status(200).json({
            success: true,
            message: "Proforma invoice updated",
            data: result.rows[0]
        });
    } catch (error) {
        console.error("updateProformaStatus error:", error);
        return res.status(500).json({ success: false, message: "Unable to update proforma invoice" });
    }
};

const deleteProforma = async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            `DELETE FROM proforma_invoices WHERE id = $1 AND ($2::integer IS NULL OR assigned_to=$2 OR created_by=$2) RETURNING id`,
            [id, req.user.role === "SALES_PERSON" ? req.user.id : null]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: "Proforma invoice not found" });
        }
        return res.status(200).json({ success: true, message: "Proforma invoice deleted" });
    } catch (error) {
        console.error("deleteProforma error:", error);
        return res.status(500).json({ success: false, message: "Unable to delete proforma invoice" });
    }
};

module.exports = {
    getProformas,
    createProforma,
    updateProformaStatus,
    deleteProforma
};
