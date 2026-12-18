const express = require("express");
const cors = require("cors");
require("dotenv").config({ override: true, quiet: true });

const pool = require("./config/db");
const {
    initCoreSchema,
    initSalarySchema,
    initSalespersonDashboardSchema,
    initQuotationSchema,
    initSalesGstSchema,
    initTimezoneSchema,
    initStaffRegistrationSchema,
    initLeadPipelineSchema,
    initProformaSchema
} = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const leadRoutes = require("./routes/leadRoutes");
const leadSourceRoutes = require("./routes/leadSourceRoutes");
const contactRoutes = require("./routes/contactRoutes");
const followUpRoutes = require("./routes/followUpRoutes");
const activityRoutes = require("./routes/activityRoutes");
const followUpOutcomeRoutes = require("./routes/followUpOutcomeRoutes");
const dealRoutes = require("./routes/dealRoutes");
const customerRoutes = require("./routes/customerRoutes");
const salesRoutes = require("./routes/salesRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const reportRoutes = require("./routes/reportRoutes");
const metaRoutes = require("./routes/metaRoutes");
const salaryRoutes = require("./routes/salaryRoutes");
const calendarRoutes = require("./routes/calendarRoutes");
const quotationRoutes = require("./routes/quotationRoutes");
const proformaRoutes = require("./routes/proformaRoutes");


const app = express();

process.on("uncaughtException", (error) => {
    console.error("Uncaught backend exception:", error);
});

process.on("unhandledRejection", (reason) => {
    console.error("Unhandled backend promise rejection:", reason);
});

app.use(cors());
app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "CRM Backend is running"
    });
});

app.get("/api/db-test", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");

        res.json({
            success: true,
            message: "Supabase PostgreSQL connected successfully",
            databaseTime: result.rows[0].now
        });
    } catch (error) {
        console.error("Database test failed:", error);

        res.status(500).json({
            success: false,
            message: "Database connection failed"
        });
    }
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/lead-sources", leadSourceRoutes);
app.use("/api/contacts", contactRoutes);
app.use("/api/follow-ups", followUpRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/follow-up-outcomes",followUpOutcomeRoutes);
app.use("/api/deals", dealRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/sales", salesRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/webhooks", metaRoutes);
app.use("/api/salaries", salaryRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/api/quotations", quotationRoutes);
app.use("/api/proformas", proformaRoutes);
app.use("/api/attendance", require("./routes/attendanceRoutes"));

app.use((error, req, res, next) => {
    if (error.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "Request payload is too large. Please shorten the content and try again."
        });
    }

    return next(error);
});


const PORT = process.env.PORT || 5000;

initCoreSchema()
    .then(() => initSalarySchema())
    .then(() => initSalespersonDashboardSchema())
    .then(() => initQuotationSchema())
    .then(() => initSalesGstSchema())
    .then(() => initTimezoneSchema())
    .then(() => initStaffRegistrationSchema())
    .then(() => initLeadPipelineSchema())
    .then(() => initProformaSchema())
    .then(() => {
        app.listen(PORT, () => {
            console.log(`CRM Backend running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.error("Schema initialization failed:", error);
        process.exit(1);
    });