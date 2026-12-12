const LEAD_STAGE_RANK = {
    NEW: 0,
    REFERENCED: 0,
    ADMIN: 0,
    FORWARDED: 1,
    CONTACTED: 1,
    IN_PROGRESS: 2,
    QUALIFIED: 2,
    QUOTATION_SENT: 3,
    PROPOSAL: 3,
    PO_RECEIVED: 4,
    NEGOTIATION: 4,
    ORDER_CONFIRMED: 5,
    DISPATCHED: 6,
    COMPLETED: 7,
    CONVERTED: 7,
    CANCELLED: 8,
    LOST: 8
};

const DEAL_TO_LEAD_STATUS = {
    QUALIFIED: "IN_PROGRESS",
    DEMO: "IN_PROGRESS",
    PROPOSAL: "QUOTATION_SENT",
    NEGOTIATION: "PO_RECEIVED",
    CLOSED_WON: "COMPLETED",
    CLOSED_LOST: "CANCELLED"
};

const advanceLeadStage = async (pool, leadId, targetStatus) => {
    if (!leadId || !targetStatus) return;

    const target = targetStatus.toUpperCase();
    const targetRank = LEAD_STAGE_RANK[target];
    if (targetRank === undefined) return;

    await pool.query(
        `UPDATE leads
         SET status = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         AND UPPER(status) NOT IN ('LOST', 'CANCELLED', 'CONVERTED', 'COMPLETED')
         AND CASE UPPER(status)
             WHEN 'NEW' THEN 0
             WHEN 'REFERENCED' THEN 0
             WHEN 'ADMIN' THEN 0
             WHEN 'FORWARDED' THEN 1
             WHEN 'CONTACTED' THEN 1
             WHEN 'IN_PROGRESS' THEN 2
             WHEN 'QUALIFIED' THEN 2
             WHEN 'QUOTATION_SENT' THEN 3
             WHEN 'PROPOSAL' THEN 3
             WHEN 'PO_RECEIVED' THEN 4
             WHEN 'NEGOTIATION' THEN 4
             WHEN 'ORDER_CONFIRMED' THEN 5
             WHEN 'DISPATCHED' THEN 6
             ELSE 0
         END < $3`,
        [target, leadId, targetRank]
    );
};

const setLeadLost = async (pool, leadId) => {
    if (!leadId) return;

    await pool.query(
        `UPDATE leads
         SET status = 'CANCELLED',
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         AND UPPER(status) NOT IN ('CONVERTED', 'COMPLETED', 'LOST', 'CANCELLED')`,
        [leadId]
    );
};

module.exports = { advanceLeadStage, setLeadLost, DEAL_TO_LEAD_STATUS };