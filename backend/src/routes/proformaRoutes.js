const express = require("express");
const {
    getProformas,
    createProforma,
    updateProformaStatus,
    deleteProforma
} = require("../controllers/proformaController");
const authenticate = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");

const router = express.Router();

router.get("/", authenticate, authorize("ADMIN", "SALES_PERSON", "SALES_MANAGER"), getProformas);
router.post("/", authenticate, authorize("ADMIN", "SALES_PERSON", "SALES_MANAGER"), createProforma);
router.patch("/:id/status", authenticate, authorize("ADMIN", "SALES_PERSON", "SALES_MANAGER"), updateProformaStatus);
router.delete("/:id", authenticate, authorize("ADMIN", "SALES_PERSON", "SALES_MANAGER"), deleteProforma);

module.exports = router;
