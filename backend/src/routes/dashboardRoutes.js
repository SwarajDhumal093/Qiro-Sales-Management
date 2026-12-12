const express = require("express");

const {
    getDashboard,
    getSalespersonDashboard
} = require("../controllers/dashboardController");

const authenticate = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");

const router = express.Router();

router.get(
    "/",
    authenticate,
    getDashboard
);

router.get(
    "/salesperson",
    authenticate,
    authorize("SALES_PERSON"),
    getSalespersonDashboard
);

module.exports = router;