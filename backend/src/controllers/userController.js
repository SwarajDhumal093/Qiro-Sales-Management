const bcrypt = require("bcrypt");
const pool = require("../config/db");
const MANAGED_ROLES = ["ADMIN", "SALES_PERSON"];

const getStaffRegistrationRequests = async (_req, res) => {
    try {
        await pool.ensureStaffRegistrationColumns();
        const result = await pool.query(
            `SELECT id, full_name, phone, email, role, status, created_at
             FROM staff_registration_requests
             WHERE status = 'PENDING'
             ORDER BY created_at ASC`
        );

        return res.status(200).json({
            success: true,
            data: { requests: result.rows }
        });
    } catch (error) {
        console.error("Get staff registration requests error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load pending staff requests"
        });
    }
};

const approveStaffRegistrationRequest = async (req, res) => {
    const requestId = Number(req.params.id);

    if (!Number.isInteger(requestId) || requestId < 1) {
        return res.status(400).json({ success: false, message: "Invalid request ID" });
    }

    let client;
    let transactionStarted = false;
    try {
        await pool.ensureStaffRegistrationColumns();
        client = await pool.connect();
        await client.query("BEGIN");
        transactionStarted = true;

        const requestResult = await client.query(
            `SELECT id, full_name, phone, email, password_hash, role, status
             FROM staff_registration_requests
             WHERE id = $1
             FOR UPDATE`,
            [requestId]
        );
        if (requestResult.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(404).json({
                success: false,
                message: "Staff registration request not found"
            });
        }

        const request = requestResult.rows[0];
        if (request.status !== "PENDING") {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(409).json({
                success: false,
                message: "This staff request has already been reviewed"
            });
        }

        const email = typeof request.email === "string" ? request.email.trim().toLowerCase() : "";
        if (!email || !request.password_hash) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(400).json({
                success: false,
                message: "This request is missing mail id or password from registration"
            });
        }

        const existingUser = await client.query(
            `SELECT id FROM users
             WHERE LOWER(COALESCE(email, '')) = $1
                OR LOWER(COALESCE(username, '')) = $1
             LIMIT 1`,
            [email]
        );
        if (existingUser.rows.length > 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(409).json({
                success: false,
                message: "An account with this mail id already exists"
            });
        }

        const requestedRole = String(request.role || "SALES_PERSON").trim().toUpperCase();
        const targetRole = MANAGED_ROLES.includes(requestedRole) ? requestedRole : "SALES_PERSON";
        const roleResult = await client.query(
            "SELECT id, name FROM roles WHERE name = $1 LIMIT 1",
            [targetRole]
        );
        if (roleResult.rows.length === 0) {
            throw new Error(`Role ${targetRole} is not configured`);
        }

        const userResult = await client.query(
            `INSERT INTO users
                (name, email, username, phone, password_hash, role_id, status)
             VALUES ($1, $2, NULL, $3, $4, $5, 'ACTIVE')
             RETURNING id, name, email, username, phone, status`,
            [request.full_name, email, request.phone, request.password_hash, roleResult.rows[0].id]
        );

        await client.query(
            `UPDATE staff_registration_requests
             SET status = 'APPROVED',
                 user_id = $1,
                 reviewed_by = $2,
                 reviewed_at = CURRENT_TIMESTAMP
             WHERE id = $3`,
            [userResult.rows[0].id, req.user.id, requestId]
        );

        await client.query("COMMIT");
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Staff account approved and activated",
            data: { user: { ...userResult.rows[0], role: roleResult.rows[0].name } }
        });
    } catch (error) {
        if (client && transactionStarted) {
            await client.query("ROLLBACK");
        }
        if (error.code === "23505") {
            return res.status(409).json({
                success: false,
                message: "An account with this mail id already exists"
            });
        }
        console.error("Approve staff registration request error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to approve staff request"
        });
    } finally {
        client?.release();
    }
};

const rejectStaffRegistrationRequest = async (req, res) => {
    const requestId = Number(req.params.id);

    if (!Number.isInteger(requestId) || requestId < 1) {
        return res.status(400).json({ success: false, message: "Invalid request ID" });
    }

    let client;
    let transactionStarted = false;
    try {
        await pool.ensureStaffRegistrationColumns();
        client = await pool.connect();
        await client.query("BEGIN");
        transactionStarted = true;

        const requestResult = await client.query(
            `SELECT id, status
             FROM staff_registration_requests
             WHERE id = $1
             FOR UPDATE`,
            [requestId]
        );
        if (requestResult.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(404).json({
                success: false,
                message: "Staff registration request not found"
            });
        }

        if (requestResult.rows[0].status !== "PENDING") {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(409).json({
                success: false,
                message: "This staff request has already been reviewed"
            });
        }

        await client.query(
            `UPDATE staff_registration_requests
             SET status = 'REJECTED',
                 reviewed_by = $1,
                 reviewed_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [req.user.id, requestId]
        );

        await client.query("COMMIT");
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: "Staff registration request rejected"
        });
    } catch (error) {
        if (client && transactionStarted) {
            await client.query("ROLLBACK");
        }
        console.error("Reject staff registration request error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to reject staff request"
        });
    } finally {
        client?.release();
    }
};

// GET AVAILABLE ROLES
const getRoles = async (req, res) => {
    try {
        const result = await pool.query(
              "SELECT id, name FROM roles WHERE name IN ('ADMIN', 'SALES_PERSON') ORDER BY id"
        );

        return res.status(200).json({
            success: true,
            message: "Roles fetched successfully",
            data: {
                roles: result.rows
            }
        });
    } catch (error) {
        console.error("Get roles error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

// CREATE USER
const createUser = async (req, res) => {
    try {
        const {
            name,
            email,
            password,
            role,
            target_amount,
            incentive_percent,
            target_start_date,
            target_end_date,
            phone
        } = req.body;

        if (!name || !email || !password || !role) {
            return res.status(400).json({
                success: false,
                message: "Name, email, password and role are required"
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters long"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const normalizedRole = role.trim().toUpperCase();
        const hasTarget = target_amount !== undefined && String(target_amount).trim() !== "";
        const hasIncentive = incentive_percent !== undefined && String(incentive_percent).trim() !== "";
        const targetAmount = hasTarget ? Number(target_amount) : 0;
        const incentivePercent = hasIncentive ? Number(incentive_percent) : 0;
        const startDate = target_start_date ? String(target_start_date).trim() : null;
        const endDate = target_end_date ? String(target_end_date).trim() : null;

        if (!MANAGED_ROLES.includes(normalizedRole)) {
            return res.status(400).json({
                success: false,
                message: "Only Admin and Sales Person roles are available"
            });
        }

        if (hasTarget && (normalizedRole !== "SALES_PERSON" || !Number.isFinite(targetAmount) || targetAmount < 0)) {
            return res.status(400).json({
                success: false,
                message: "A non-negative target can only be set for a salesperson"
            });
        }

        if (hasIncentive && (normalizedRole !== "SALES_PERSON" || !Number.isFinite(incentivePercent) || incentivePercent < 10 || incentivePercent > 100)) {
            return res.status(400).json({
                success: false,
                message: "Incentive percentage must be between 10% and 100%"
            });
        }

        if (startDate && endDate && endDate < startDate) {
            return res.status(400).json({
                success: false,
                message: "Target end date cannot be earlier than start date"
            });
        }

        // Check role
        const roleResult = await pool.query(
            "SELECT id, name FROM roles WHERE name = $1",
            [normalizedRole]
        );

        if (roleResult.rows.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid role"
            });
        }

        // Check duplicate email
        const existingUser = await pool.query(
            `SELECT id FROM users
             WHERE LOWER(email) = $1 OR LOWER(COALESCE(username, '')) = $1`,
            [normalizedEmail]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const client = await pool.connect();
        let user;
        try {
            await client.query("BEGIN");
            const result = await client.query(
                `INSERT INTO users
                    (name, email, password_hash, role_id, phone)
                 VALUES ($1, $2, $3, $4, $5)
                 RETURNING id, name, email, username, phone, role_id, status, created_at`,
                [
                    name.trim(),
                    normalizedEmail,
                    passwordHash,
                    roleResult.rows[0].id,
                    typeof phone === "string" && phone.trim() ? phone.trim() : null
                ]
            );
            user = result.rows[0];

            if (normalizedRole === "SALES_PERSON" && (hasTarget || hasIncentive || startDate || endDate)) {
                const refDate = startDate ? new Date(startDate) : new Date();
                const targetMonth = Number.isNaN(refDate.getTime()) ? new Date().getMonth() + 1 : refDate.getMonth() + 1;
                const targetYear = Number.isNaN(refDate.getTime()) ? new Date().getFullYear() : refDate.getFullYear();
                await client.query(
                    `INSERT INTO salary_profiles
                        (user_id, target_amount, incentive_percent, target_month, target_year, target_start_date, target_end_date, updated_at)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
                     ON CONFLICT (user_id)
                     DO UPDATE SET
                        target_amount = EXCLUDED.target_amount,
                        incentive_percent = EXCLUDED.incentive_percent,
                        target_month = EXCLUDED.target_month,
                        target_year = EXCLUDED.target_year,
                        target_start_date = EXCLUDED.target_start_date,
                        target_end_date = EXCLUDED.target_end_date,
                        updated_at = NOW()`,
                    [user.id, targetAmount, incentivePercent, targetMonth, targetYear, startDate, endDate]
                );
            }

            await client.query("COMMIT");
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }

        return res.status(201).json({
            success: true,
            message: "User created successfully",
            data: {
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    username: user.username,
                    phone: user.phone,
                    role: roleResult.rows[0].name,
                    status: user.status,
                    createdAt: user.created_at
                }
            }
        });

    } catch (error) {
        console.error("Create user error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// GET ALL USERS
const getUsers = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                u.id,
                u.name,
                u.email,
                u.username,
                u.phone,
                r.name AS role,
                u.status,
                u.created_at,
                u.updated_at,
                sp.target_amount,
                sp.incentive_percent,
                sp.target_start_date,
                sp.target_end_date
             FROM users u
             JOIN roles r ON u.role_id = r.id
             LEFT JOIN salary_profiles sp ON sp.user_id = u.id
             ORDER BY u.created_at DESC`
        );

        return res.status(200).json({
            success: true,
            message: "Users fetched successfully",
            data: {
                users: result.rows
            }
        });

    } catch (error) {
        console.error("Get users error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// GET SINGLE USER
const getUserById = async (req, res) => {
    try {
        const { id } = req.params;

        const result = await pool.query(
            `SELECT
                u.id,
                u.name,
                u.email,
                u.username,
                u.phone,
                r.name AS role,
                u.status,
                u.created_at,
                u.updated_at
             FROM users u
             JOIN roles r ON u.role_id = r.id
             WHERE u.id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "User fetched successfully",
            data: {
                user: result.rows[0]
            }
        });

    } catch (error) {
        console.error("Get user error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// UPDATE USER
const updateUser = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            name,
            email,
            phone,
            target_amount,
            incentive_percent,
            target_start_date,
            target_end_date
        } = req.body;

        if (!name) {
            return res.status(400).json({
                success: false,
                message: "Name is required"
            });
        }

        const currentUserResult = await pool.query(
            `SELECT id, email, username, phone FROM users WHERE id = $1`,
            [id]
        );

        if (currentUserResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const currentUser = currentUserResult.rows[0];
        const body = req.body || {};
        const emailProvided = Object.prototype.hasOwnProperty.call(body, "email");
        const phoneProvided = Object.prototype.hasOwnProperty.call(body, "phone");

        const normalizedEmail = emailProvided
            ? (typeof email === "string" && email.trim() ? email.trim().toLowerCase() : (currentUser.username ? null : currentUser.email))
            : currentUser.email;

        const nextPhone = phoneProvided
            ? (typeof phone === "string" && phone.trim() ? phone.trim() : null)
            : currentUser.phone;

        if (normalizedEmail) {
            const emailCheck = await pool.query(
                `SELECT id FROM users
                 WHERE (LOWER(email) = $1 OR LOWER(COALESCE(username, '')) = $1)
                   AND id != $2`,
                [normalizedEmail, id]
            );

            if (emailCheck.rows.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: "Email already used by another user"
                });
            }
        }

        const result = await pool.query(
            `UPDATE users
             SET name = $1,
                 email = $2,
                 phone = $3,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $4
             RETURNING id, name, email, username, phone, role_id, status, updated_at`,
            [
                name.trim(),
                normalizedEmail,
                nextPhone,
                id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const hasTarget = target_amount !== undefined && String(target_amount).trim() !== "";
        const hasIncentive = incentive_percent !== undefined && String(incentive_percent).trim() !== "";
        if (hasIncentive) {
            const pct = Number(incentive_percent);
            if (!Number.isFinite(pct) || pct < 10 || pct > 100) {
                return res.status(400).json({
                    success: false,
                    message: "Incentive percentage must be between 10% and 100%"
                });
            }
        }
        const startDate = target_start_date ? String(target_start_date).trim() : null;
        const endDate = target_end_date ? String(target_end_date).trim() : null;
        if (hasTarget || hasIncentive || startDate || endDate) {
            const refDate = startDate ? new Date(startDate) : new Date();
            const targetMonth = Number.isNaN(refDate.getTime()) ? new Date().getMonth() + 1 : refDate.getMonth() + 1;
            const targetYear = Number.isNaN(refDate.getTime()) ? new Date().getFullYear() : refDate.getFullYear();
            await pool.query(
                `INSERT INTO salary_profiles
                    (user_id, target_amount, incentive_percent, target_month, target_year, target_start_date, target_end_date, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
                 ON CONFLICT (user_id)
                 DO UPDATE SET
                    target_amount = COALESCE($8, salary_profiles.target_amount),
                    incentive_percent = COALESCE($9, salary_profiles.incentive_percent),
                    target_month = EXCLUDED.target_month,
                    target_year = EXCLUDED.target_year,
                    target_start_date = COALESCE($6, salary_profiles.target_start_date),
                    target_end_date = COALESCE($7, salary_profiles.target_end_date),
                    updated_at = NOW()`,
                [
                    id,
                    hasTarget ? Number(target_amount) : 0,
                    hasIncentive ? Number(incentive_percent) : 10,
                    targetMonth,
                    targetYear,
                    startDate,
                    endDate,
                    hasTarget ? Number(target_amount) : null,
                    hasIncentive ? Number(incentive_percent) : null
                ]
            );
        }

        return res.status(200).json({
            success: true,
            message: "User updated successfully",
            data: {
                user: result.rows[0]
            }
        });

    } catch (error) {
        console.error("Update user error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// UPDATE USER STATUS
const updateUserStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!["ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be ACTIVE or INACTIVE"
            });
        }

        const result = await pool.query(
            `UPDATE users
             SET status = $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2
             RETURNING id, name, email, status`,
            [status, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "User status updated successfully",
            data: {
                user: result.rows[0]
            }
        });

    } catch (error) {
        console.error("Update status error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// CHANGE USER ROLE
const updateUserRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { role } = req.body;

        if (!role) {
            return res.status(400).json({
                success: false,
                message: "Role is required"
            });
        }

        const normalizedRole = role.trim().toUpperCase();

        if (!MANAGED_ROLES.includes(normalizedRole)) {
            return res.status(400).json({
                success: false,
                message: "Only Admin and Sales Person roles are available"
            });
        }

        const roleResult = await pool.query(
            "SELECT id, name FROM roles WHERE name = $1",
            [normalizedRole]
        );

        if (roleResult.rows.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid role"
            });
        }

        const result = await pool.query(
            `UPDATE users
             SET role_id = $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2
             RETURNING id, name, email, role_id, status`,
            [
                roleResult.rows[0].id,
                id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "User role updated successfully",
            data: {
                user: {
                    id: result.rows[0].id,
                    name: result.rows[0].name,
                    email: result.rows[0].email,
                    role: roleResult.rows[0].name,
                    status: result.rows[0].status
                }
            }
        });

    } catch (error) {
        console.error("Update role error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// DELETE USER
const deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        if (Number(id) === Number(req.user.id)) {
            return res.status(400).json({
                success: false,
                message: "You cannot delete your own account"
            });
        }

        const result = await pool.query(
            "DELETE FROM users WHERE id = $1 RETURNING id",
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "User deleted successfully"
        });
    } catch (error) {
        console.error("Delete user error:", error);

        if (error.code === "23503") {
            return res.status(409).json({
                success: false,
                message: "This user cannot be deleted because they have related CRM records. Deactivate the user instead."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const deleteCustomerAccounts = async (req, res) => {
    let client;
    try {
        client = await pool.connect();
        await client.query("BEGIN");
        const result = await client.query(
            `DELETE FROM users u
             USING roles r
             WHERE u.role_id = r.id
               AND r.name = 'CUSTOMER'
             RETURNING u.id`
        );
        await client.query("COMMIT");

        return res.status(200).json({
            success: true,
            message: "Customer login accounts deleted",
            data: { deletedCount: result.rowCount }
        });
    } catch (error) {
        if (client) await client.query("ROLLBACK");
        console.error("Delete customer accounts error:", error);

        if (error.code === "23503") {
            return res.status(409).json({
                success: false,
                message: "Customer accounts have linked records and could not be deleted. No accounts were removed."
            });
        }
        return res.status(500).json({
            success: false,
            message: "Unable to delete customer login accounts"
        });
    } finally {
        client?.release();
    }
};


module.exports = {
    getStaffRegistrationRequests,
    approveStaffRegistrationRequest,
    rejectStaffRegistrationRequest,
    getRoles,
    createUser,
    getUsers,
    getUserById,
    updateUser,
    updateUserStatus,
    updateUserRole,
    deleteUser,
    deleteCustomerAccounts
};