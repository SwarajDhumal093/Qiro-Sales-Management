const pool = require("../config/db");
const {
    createAndPushNotification,
    ensureDeviceTokensTable,
    getFirebaseServiceAccount,
    registerDeviceToken,
    sendPushToUsers,
    unregisterDeviceToken
} = require("../services/pushNotifications");

// CREATE NOTIFICATION
const createNotification = async (req, res) => {
    try {
        const {
            user_id,
            title,
            message,
            notification_type,
            related_id,
            related_type,
            scheduled_at
        } = req.body;

        if (!user_id || !title || !message || !notification_type) {
            return res.status(400).json({
                success: false,
                message: "user_id, title, message and notification_type are required"
            });
        }

        // Check that target user exists
        const userCheck = await pool.query(
            `SELECT id FROM users WHERE id = $1`,
            [user_id]
        );

        if (userCheck.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const created = await createAndPushNotification({
            user_id,
            title,
            message,
            notification_type,
            related_id: related_id || null,
            related_type: related_type || null,
            scheduled_at: scheduled_at || null
        });

        res.status(201).json({
            success: true,
            message: "Notification created successfully",
            data: created
        });

    } catch (error) {
        console.error("Create notification error:", error);

        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// GET MY NOTIFICATIONS
const getMyNotifications = async (req, res) => {
    try {

        const userId = req.user.id;

        const result = await pool.query(
            `
            SELECT *
            FROM notifications
            WHERE user_id = $1
            ORDER BY created_at DESC
            `,
            [userId]
        );

        res.status(200).json({
            success: true,
            count: result.rows.length,
            data: result.rows
        });

    } catch (error) {
        console.error("Get notifications error:", error);

        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// GET UNREAD NOTIFICATIONS
const getUnreadNotifications = async (req, res) => {
    try {

        const userId = req.user.id;

        const result = await pool.query(
            `
            SELECT *
            FROM notifications
            WHERE user_id = $1
            AND is_read = FALSE
            ORDER BY created_at DESC
            `,
            [userId]
        );

        res.status(200).json({
            success: true,
            count: result.rows.length,
            data: result.rows
        });

    } catch (error) {
        console.error("Get unread notifications error:", error);

        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// MARK ONE AS READ
const markAsRead = async (req, res) => {
    try {

        const { id } = req.params;
        const userId = req.user.id;

        const result = await pool.query(
            `
            UPDATE notifications
            SET
                is_read = TRUE,
                read_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            AND user_id = $2
            RETURNING *
            `,
            [id, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Notification not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Notification marked as read",
            data: result.rows[0]
        });

    } catch (error) {
        console.error("Mark notification read error:", error);

        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// MARK ALL AS READ
const markAllAsRead = async (req, res) => {
    try {

        const userId = req.user.id;

        const result = await pool.query(
            `
            UPDATE notifications
            SET
                is_read = TRUE,
                read_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1
            AND is_read = FALSE
            `,
            [userId]
        );

        res.status(200).json({
            success: true,
            message: "All notifications marked as read",
            updated_count: result.rowCount
        });

    } catch (error) {
        console.error("Mark all notifications read error:", error);

        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// DELETE NOTIFICATION
const deleteNotification = async (req, res) => {
    try {

        const { id } = req.params;
        const userId = req.user.id;

        const result = await pool.query(
            `
            DELETE FROM notifications
            WHERE id = $1
            AND user_id = $2
            RETURNING *
            `,
            [id, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Notification not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Notification deleted successfully"
        });

    } catch (error) {
        console.error("Delete notification error:", error);

        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// REGISTER MOBILE DEVICE PUSH TOKEN
const saveDeviceToken = async (req, res) => {
    try {
        const token = req.body?.token;
        const platform = req.body?.platform || "android";
        const deviceName = req.body?.device_name || req.body?.deviceName || null;

        if (!token || !String(token).trim()) {
            return res.status(400).json({
                success: false,
                message: "Device token is required"
            });
        }

        const saved = await registerDeviceToken({
            userId: req.user.id,
            token,
            platform,
            deviceName
        });

        res.status(200).json({
            success: true,
            message: "Device push token registered",
            data: saved
        });
    } catch (error) {
        console.error("Save device token error:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

// UNREGISTER MOBILE DEVICE PUSH TOKEN
const removeDeviceToken = async (req, res) => {
    try {
        const token = req.body?.token || req.query?.token;
        if (!token || !String(token).trim()) {
            return res.status(400).json({
                success: false,
                message: "Device token is required"
            });
        }

        const removed = await unregisterDeviceToken({
            userId: req.user.id,
            token
        });

        res.status(200).json({
            success: true,
            message: "Device push token removed",
            removed
        });
    } catch (error) {
        console.error("Remove device token error:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

// CHECK PUSH CONFIGURATION STATUS (safe metadata only)
const getPushStatus = async (req, res) => {
    try {
        const creds = getFirebaseServiceAccount();
        await ensureDeviceTokensTable();
        const countRes = await pool.query(`SELECT COUNT(*)::INTEGER AS total FROM user_device_tokens`);

        res.status(200).json({
            success: true,
            data: {
                configured: Boolean(creds),
                projectId: creds?.projectId || null,
                registeredDevices: countRes.rows[0]?.total || 0
            }
        });
    } catch (error) {
        console.error("Push status error:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

// SEND TEST PUSH TO CURRENT USER (OR SPECIFIED USER FOR ADMIN)
const sendTestPush = async (req, res) => {
    try {
        const isAdmin = String(req.user?.role || "").toUpperCase() === "ADMIN";
        const targetUserId = isAdmin && req.body?.user_id ? Number(req.body.user_id) : req.user.id;
        const title = String(req.body?.title || "Qiro CRM Test Notification").slice(0, 120);
        const body = String(req.body?.message || "Push notifications are active for this device.").slice(0, 500);

        const summary = await sendPushToUsers([targetUserId], {
            title,
            body,
            data: { notification_type: "TEST_PUSH" }
        });

        res.status(200).json({
            success: true,
            data: summary
        });
    } catch (error) {
        console.error("Test push error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to dispatch test push notification"
        });
    }
};

module.exports = {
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
};