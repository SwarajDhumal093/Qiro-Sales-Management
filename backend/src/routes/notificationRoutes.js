const express = require("express");

const router = express.Router();

const authenticate = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");

const {
    createNotification,
    getMyNotifications,
    getUnreadNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    saveDeviceToken,
    removeDeviceToken,
    getPushStatus,
    sendTestPush
} = require("../controllers/notificationController");


// Mobile push token registration & status
router.get(
    "/push-status",
    authenticate,
    authorize("ADMIN"),
    getPushStatus
);

router.post(
    "/device-token",
    authenticate,
    saveDeviceToken
);

router.delete(
    "/device-token",
    authenticate,
    removeDeviceToken
);

router.post(
    "/test-push",
    authenticate,
    sendTestPush
);


// Create notification
router.post(
    "/",
    authenticate,
    authorize("ADMIN", "SALES_MANAGER", "SALES_PERSON"),
    createNotification
);


// Get current user's notifications
router.get(
    "/",
    authenticate,
    getMyNotifications
);


// Get unread notifications
router.get(
    "/unread",
    authenticate,
    getUnreadNotifications
);


// Mark all as read
router.put(
    "/read-all",
    authenticate,
    markAllAsRead
);


// Mark one as read
router.put(
    "/:id/read",
    authenticate,
    markAsRead
);


// Delete notification
router.delete(
    "/:id",
    authenticate,
    deleteNotification
);


module.exports = router;