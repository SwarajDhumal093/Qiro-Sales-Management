const pool = require("../config/db");
const TEMPERATURES = ["HOT", "WARM", "COLD"];

const getDashboard = async (req, res) => {
    try {
        const user = req.user;

        // Basic user information
        const userInfo = {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role
        };

        return res.status(200).json({
            success: true,
            message: "Dashboard data fetched successfully",
            data: {
                user: userInfo,
                metrics: {
                    totalLeads: 0,
                    totalCustomers: 0,
                    totalFollowUps: 0,
                    totalSales: 0,
                    totalRevenue: 0,
                    conversionRate: 0
                }
            }
        });

    } catch (error) {
        console.error("Dashboard error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const getSalespersonDashboard = async (req, res) => {
    try {
        const userId = req.user.id;
        const now = new Date();
        const currentMonth = now.getMonth() + 1;
        const currentYear = now.getFullYear();
        const days = [7,30,60,90].includes(Number(req.query.period)) ? Number(req.query.period) : null;
        const chartPeriod = days ? (days <= 30 ? "day" : "week") : req.query.period === "monthly" ? "month" : "week";
        const bucketCount = chartPeriod === "month" ? 6 : 8;

        const [profileResult, achievementResult, countsResult, trendResult, temperatureResult] =
            await Promise.all([
                pool.query(
                    `SELECT basic_salary, allowances, deductions, bonus, incentive,
                            target_amount, target_month, target_year, target_period
                     FROM salary_profiles WHERE user_id = $1`,
                    [userId]
                ),
                pool.query(
                    `WITH sales_total AS (
                        SELECT COALESCE(SUM(CASE WHEN UPPER(payment_status) IN ('CANCELLED', 'REFUNDED') THEN 0 ELSE amount_paid END), 0) AS amount
                        FROM sales
                        WHERE assigned_to = $1
                          AND COALESCE(sale_date::timestamp, created_at) >= date_trunc('month', CURRENT_DATE)
                          AND COALESCE(sale_date::timestamp, created_at) < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'
                    )
                    SELECT sales_total.amount
                    FROM sales_total`,
                    [userId]
                ),
                pool.query(
                    `SELECT
                        (SELECT COUNT(*)::INTEGER
                         FROM leads
                         WHERE assigned_to = $1
                           AND COALESCE(UPPER(status), 'NEW') NOT IN ('CONVERTED', 'LOST', 'CLOSED_WON', 'CLOSED_LOST')) AS active_leads,
                        (SELECT COUNT(*)::INTEGER
                         FROM quotations
                         WHERE assigned_to = $1
                           AND UPPER(status) = 'SENT'
                           AND sent_at >= date_trunc('month', CURRENT_DATE)
                           AND sent_at < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month') AS quoted_count,
                        (SELECT COALESCE(SUM(total_amount), 0)
                         FROM quotations
                         WHERE assigned_to = $1
                           AND UPPER(status) = 'SENT'
                           AND sent_at >= date_trunc('month', CURRENT_DATE)
                           AND sent_at < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month') AS quoted_value`,
                    [userId]
                ),
                pool.query(
                    `WITH bounds AS (
                        SELECT CASE WHEN $4::integer IS NOT NULL THEN date_trunc($1, CURRENT_DATE - ($4::integer - 1)) ELSE date_trunc($1, CURRENT_TIMESTAMP) -
                                   (($2::INTEGER - 1) * CASE WHEN $1 = 'week'
                                       THEN INTERVAL '1 week' ELSE INTERVAL '1 month' END) END AS first_bucket,
                               date_trunc($1, CURRENT_TIMESTAMP) AS current_bucket,
                               CASE WHEN $1 = 'day' THEN INTERVAL '1 day' WHEN $1 = 'week' THEN INTERVAL '1 week' ELSE INTERVAL '1 month' END AS step
                    ),
                    buckets AS (
                        SELECT generate_series(first_bucket, current_bucket, step) AS bucket_start
                        FROM bounds
                    ),
                    lead_progress AS (
                        SELECT date_trunc($1, l.created_at) AS bucket_start, COUNT(*)::INTEGER AS value
                        FROM leads l CROSS JOIN bounds b
                        WHERE l.assigned_to = $3 AND l.created_at >= CASE WHEN $4::integer IS NOT NULL THEN CURRENT_DATE - ($4::integer - 1) ELSE b.first_bucket END AND l.created_at < CURRENT_DATE + INTERVAL '1 day'
                        GROUP BY 1
                    ),
                    quoted AS (
                        SELECT date_trunc($1, q.sent_at) AS bucket_start, COUNT(*)::INTEGER AS value
                        FROM quotations q CROSS JOIN bounds b
                        WHERE q.assigned_to = $3 AND UPPER(q.status) = 'SENT'
                          AND q.sent_at >= CASE WHEN $4::integer IS NOT NULL THEN CURRENT_DATE - ($4::integer - 1) ELSE b.first_bucket END AND q.sent_at < CURRENT_DATE + INTERVAL '1 day'
                        GROUP BY 1
                    ),
                    engagement AS (
                        SELECT date_trunc($1, h.changed_at) AS bucket_start,
                               COUNT(*) FILTER (WHERE h.engagement_status = 'INTERESTED')::INTEGER AS interested,
                               COUNT(*) FILTER (WHERE h.engagement_status = 'NOT_INTERESTED')::INTEGER AS not_interested
                        FROM lead_engagement_history h CROSS JOIN bounds b
                        WHERE h.assigned_to = $3 AND h.changed_at >= CASE WHEN $4::integer IS NOT NULL THEN CURRENT_DATE - ($4::integer - 1) ELSE b.first_bucket END AND h.changed_at < CURRENT_DATE + INTERVAL '1 day'
                        GROUP BY 1
                    )
                    SELECT
                        to_char(b.bucket_start, CASE WHEN $1 IN ('day','week') THEN 'DD Mon' ELSE 'Mon YYYY' END) AS label,
                        COALESCE(lp.value, 0)::INTEGER AS lead_progress,
                        COALESCE(q.value, 0)::INTEGER AS quoted,
                        COALESCE(e.interested, 0)::INTEGER AS interested,
                        COALESCE(e.not_interested, 0)::INTEGER AS not_interested
                    FROM buckets b
                    LEFT JOIN lead_progress lp USING (bucket_start)
                    LEFT JOIN quoted q USING (bucket_start)
                    LEFT JOIN engagement e USING (bucket_start)
                    ORDER BY b.bucket_start`,
                    [chartPeriod, bucketCount, userId, days]
                ),
                pool.query(
                    `WITH lead_scores AS (
                        SELECT l.temperature,
                               CASE UPPER(l.status)
                                   WHEN 'NEW' THEN 30
                                   WHEN 'CONTACTED' THEN 50
                                   WHEN 'QUALIFIED' THEN 65
                                   WHEN 'INTERESTED' THEN 65
                                   WHEN 'DEMO' THEN 75
                                   WHEN 'PROPOSAL' THEN 80
                                   WHEN 'QUOTED' THEN 80
                                   WHEN 'NEGOTIATION' THEN 90
                                   WHEN 'CONVERTED' THEN 100
                                   WHEN 'WON' THEN 100
                                   ELSE 0
                               END
                               + CASE WHEN NULLIF(BTRIM(l.email), '') IS NOT NULL THEN 5 ELSE 0 END
                               + CASE WHEN NULLIF(BTRIM(l.phone), '') IS NOT NULL THEN 5 ELSE 0 END
                               + CASE WHEN NULLIF(BTRIM(l.company), '') IS NOT NULL THEN 5 ELSE 0 END
                               + CASE WHEN l.source_id IS NOT NULL THEN 5 ELSE 0 END
                               + CASE WHEN COALESCE(l.amount, 0) > 0 THEN 5 ELSE 0 END
                               + CASE WHEN LENGTH(BTRIM(COALESCE(l.notes, ''))) >= 20 THEN 5 ELSE 0 END AS score
                        FROM leads l
                        WHERE l.assigned_to = $1
                    ),
                    scored AS (
                        SELECT CASE
                            WHEN UPPER(COALESCE(temperature, '')) IN ('HOT', 'WARM', 'COLD')
                                THEN UPPER(temperature)
                            WHEN score >= 80 THEN 'HOT'
                            WHEN score >= 50 THEN 'WARM'
                            ELSE 'COLD'
                        END AS temperature
                        FROM lead_scores
                    )
                    SELECT temperature, COUNT(*)::INTEGER AS count
                    FROM scored
                    GROUP BY temperature`,
                    [userId]
                )
            ]);

        const profile = profileResult.rows[0] || {};
        const currentTarget = Number(profile.target_month) === currentMonth &&
            Number(profile.target_year) === currentYear &&
            String(profile.target_period || "MONTHLY").toUpperCase() === "MONTHLY"
            ? Number(profile.target_amount) || 0
            : 0;
        const achievedTarget = Number(achievementResult.rows[0]?.amount) || 0;
        const earnedCommission = currentTarget > 0 && achievedTarget >= currentTarget
            ? currentTarget * 0.02
            : 0;
        const currentSalary = Math.max(
            0,
            (Number(profile.basic_salary) || 0) +
            (Number(profile.allowances) || 0) +
            (Number(profile.bonus) || 0) +
            (Number(profile.incentive) || 0) -
            (Number(profile.deductions) || 0) +
            earnedCommission
        );
        const counts = countsResult.rows[0] || {};
        const temperatureCounts = new Map(
            temperatureResult.rows.map((row) => [row.temperature, Number(row.count) || 0])
        );
        const totalLeads = TEMPERATURES.reduce((total, temperature) => total + (temperatureCounts.get(temperature) || 0), 0);
        const temperatureBreakdown = TEMPERATURES.map((temperature) => {
            const count = temperatureCounts.get(temperature) || 0;
            return {
                temperature: temperature[0] + temperature.slice(1).toLowerCase(),
                count,
                percentage: totalLeads ? Math.round((count / totalLeads) * 1000) / 10 : 0
            };
        });

        return res.status(200).json({
            success: true,
            message: "Salesperson dashboard data fetched successfully",
            data: {
                period: days || (chartPeriod === "week" ? "weekly" : "monthly"),
                kpis: {
                    monthlyTarget: currentTarget,
                    achievedTarget,
                    pendingTarget: Math.max(0, currentTarget - achievedTarget),
                    currentSalary,
                    activeLeads: Number(counts.active_leads) || 0,
                    quotedCount: Number(counts.quoted_count) || 0,
                    quotedValue: Number(counts.quoted_value) || 0
                },
                leadTrends: trendResult.rows.map((row) => ({
                    label: row.label,
                    leadProgress: Number(row.lead_progress) || 0,
                    quoted: Number(row.quoted) || 0,
                    interested: Number(row.interested) || 0,
                    notInterested: Number(row.not_interested) || 0
                })),
                temperatureBreakdown
            }
        });
    } catch (error) {
        console.error("Salesperson dashboard error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load salesperson dashboard"
        });
    }
};

module.exports = {
    getDashboard,
    getSalespersonDashboard
};