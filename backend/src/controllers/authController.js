const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");


const register = (_req, res) =>
    res.status(403).json({
        success: false,
        message: "Public registration is disabled. Contact an administrator for an account."
    });

const createStaffRequest = async (req, res) => {
    const name = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
    const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
    const normalizedPhone = phone.replace(/\D/g, "");

    if (name.length < 2 || name.length > 160) {
        return res.status(400).json({
            success: false,
            message: "Full name must be between 2 and 160 characters"
        });
    }

    if (!/^[0-9+\s().-]+$/.test(phone) || normalizedPhone.length < 8 || normalizedPhone.length > 15) {
        return res.status(400).json({
            success: false,
            message: "Enter 8 to 15 digits, using only digits and optional +, spaces, parentheses, dots, or hyphens"
        });
    }

    try {
        const result = await pool.query(
            `INSERT INTO staff_registration_requests
                (full_name, phone, normalized_phone)
             VALUES ($1, $2, $3)
             RETURNING id, full_name, phone, role, status, created_at`,
            [name, phone, normalizedPhone]
        );

        return res.status(201).json({
            success: true,
            message: "Your staff registration request is awaiting admin approval",
            data: { request: result.rows[0] }
        });
    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({
                success: false,
                message: "A request with this phone number is already pending"
            });
        }

        console.error("Create staff registration request error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to submit your registration request"
        });
    }
};

const login = async (req, res) => {
    try {
        const { email, username, password } = req.body;
        const loginIdentifier = String(username ?? email ?? "").trim().toLowerCase();

        // 1. Validate input
        if (!loginIdentifier || !password) {
            return res.status(400).json({
                success: false,
                message: "Username/email and password are required"
            });
        }

        // 3. Find user
        const result = await pool.query(
            `SELECT 
                u.id,
                u.name,
                u.email,
                u.username,
                u.phone,
                u.password_hash,
                u.status,
                u.token_version,
                r.name AS role
             FROM users u
             JOIN roles r ON u.role_id = r.id
             WHERE LOWER(COALESCE(u.username, '')) = $1
                OR LOWER(COALESCE(u.email, '')) = $1
             ORDER BY CASE WHEN LOWER(COALESCE(u.username, '')) = $1 THEN 0 ELSE 1 END
             LIMIT 1`,
            [loginIdentifier]
        );

        // 4. User not found
        if (result.rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const user = result.rows[0];

        // 5. Check account status
        if (user.status !== "ACTIVE") {
            return res.status(403).json({
                success: false,
                message: "Your account is inactive"
            });
        }

        // 6. Compare password
        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        if (!["ADMIN", "SALES_PERSON"].includes(String(user.role).toUpperCase())) {
            return res.status(403).json({
                success: false,
                message: "This account role is no longer supported"
            });
        }

        // 7. Generate JWT
        const token = jwt.sign(
    {
        userId: user.id,
        tokenVersion: user.token_version
    },
    process.env.JWT_SECRET,
    {
        expiresIn: "1d"
    }
);

        // 8. Send response
        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: {
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    username: user.username,
                    phone: user.phone,
                    role: user.role,
                    status: user.status
                }
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const updateProfile = async (req, res) => {
    try {
        const userId = req.user.id;
        const { name, email } = req.body;

        if (!name || !email) {
            return res.status(400).json({
                success: false,
                message: "Name and email are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const emailCheck = await pool.query(
            `SELECT id
             FROM users
             WHERE email = $1 AND id != $2`,
            [normalizedEmail, userId]
        );

        if (emailCheck.rows.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Email already used by another user"
            });
        }

        const result = await pool.query(
            `UPDATE users
             SET name = $1,
                 email = $2,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING id, name, email, status`,
            [
                name.trim(),
                normalizedEmail,
                userId
            ]
        );

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            data: {
                user: result.rows[0]
            }
        });

    } catch (error) {
        console.error("Update profile error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const changePassword = async (req, res) => {
    try {
        const userId = req.user.id;
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                message: "Current password and new password are required"
            });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({
                success: false,
                message: "New password must be at least 6 characters long"
            });
        }

        const result = await pool.query(
            `SELECT password_hash
             FROM users
             WHERE id = $1`,
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const passwordMatch = await bcrypt.compare(
            currentPassword,
            result.rows[0].password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Current password is incorrect"
            });
        }

        const newPasswordHash = await bcrypt.hash(
            newPassword,
            10
        );

        await pool.query(
            `UPDATE users
             SET password_hash = $1,
                 token_version = token_version + 1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [
                newPasswordHash,
                userId
            ]
        );

        return res.status(200).json({
            success: true,
            message: "Password changed successfully. Please login again."
        });

    } catch (error) {
        console.error("Change password error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const logout = async (req, res) => {
    try {
        await pool.query(
            `UPDATE users
             SET token_version = token_version + 1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [req.user.id]
        );

        return res.status(200).json({
            success: true,
            message: "Logout successful"
        });

    } catch (error) {
        console.error("Logout error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

module.exports = {
    register,
    createStaffRequest,
    login,
    updateProfile,
    changePassword,
    logout
};