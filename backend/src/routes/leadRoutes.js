const express = require("express");

const {
    createLead,
    getLeads,
    getLeadById,
    updateLead,
    deleteLead,
    updateLeadStatus,
    assignLead
} = require("../controllers/leadController");

const authenticate = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");
const { lookupCityLocation } = require("../services/leadLocation");

const router = express.Router();

router.post(
    "/",
    authenticate,
    authorize("ADMIN", "SALES_MANAGER", "SALES_PERSON"),
    createLead
);

router.get(
    "/",
    authenticate,
    authorize("ADMIN", "SALES_MANAGER", "SALES_PERSON"),
    getLeads
);

router.get(
    "/location-lookup",
    authenticate,
    authorize("ADMIN", "SALES_MANAGER", "SALES_PERSON"),
    async (req, res) => {
        try {
            const city = String(req.query?.city || "").trim();
            const address = String(req.query?.address || "").trim();
            const country = String(req.query?.country || "").trim();
            if (city.length < 2) {
                return res.json({ success: true, data: null });
            }
            const resolved = await lookupCityLocation(city, address, country);
            return res.json({ success: true, data: resolved });
        } catch (error) {
            console.error("Location lookup error:", error);
            return res.json({ success: true, data: null });
        }
    }
);

router.get(
    "/:id",
    authenticate,
    authorize("ADMIN", "SALES_MANAGER", "SALES_PERSON"),
    getLeadById
);

router.put(
    "/:id",
    authenticate,
    authorize("ADMIN", "SALES_MANAGER", "SALES_PERSON"),
    updateLead
);

router.delete(
    "/:id",
    authenticate,
    authorize("ADMIN", "SALES_PERSON"),
    deleteLead
);

router.patch(
    "/:id/status",
    authenticate,
    authorize("ADMIN", "SALES_MANAGER", "SALES_PERSON"),
    updateLeadStatus
);

router.patch(
    "/:id/assign",
    authenticate,
    authorize("ADMIN"),
    assignLead
);

module.exports = router;