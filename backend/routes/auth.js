const express = require("express");
const { pool } = require("../db");
const { hashPassword, verifyPassword, signToken, requireAuth } = require("../auth");
const { validateBody, validatePositiveIntParam } = require("../middleware/validate");

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^[6-9]\d{9}$/;
const NAME_RE = /^[A-Za-z][A-Za-z .]{2,}$/;
const GENDERS = ["Female", "Male", "Other", "Prefer not to say"];

const validateRegister = validateBody((body) => {
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const phone = String(body.phone || "").trim();
    const role = ["Patient", "Clinic Staff", "Admin"].includes(body.role) ? body.role : "Patient";
    const address = String(body.address || "").trim();
    const locale_code = ["en", "kn", "hi"].includes(body.locale_code) ? body.locale_code : "en";

    if (!NAME_RE.test(name) || !EMAIL_RE.test(email) || !PHONE_RE.test(phone) || password.length < 8) {
        return { error: "Name (min 3 letters), valid email, 10-digit mobile number and password (min 8 chars) are required." };
    }
    return { data: { name, email, password, phone, role, address, locale_code } };
});

const validateLogin = validateBody((body) => {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) {
        return { error: "Email and password are required." };
    }
    return { data: { email, password } };
});

const validateProfile = validateBody((body) => {
    const name = body.name !== undefined ? String(body.name).trim() : null;
    const phone = body.phone !== undefined ? String(body.phone).trim() : null;
    const address = body.address !== undefined ? String(body.address).trim() : null;
    const locale_code = ["en", "kn", "hi"].includes(body.locale_code) ? body.locale_code : null;

    if (name !== null && !NAME_RE.test(name)) {
        return { error: "Name must use letters and spaces only (min 3 characters)." };
    }
    if (phone !== null && !PHONE_RE.test(phone)) {
        return { error: "Mobile number must be 10 digits starting with 6, 7, 8 or 9." };
    }

    let hasAge = false;
    let age = null;
    if (body.age !== undefined) {
        hasAge = true;
        if (body.age !== "" && body.age !== null) {
            const parsedAge = Number(body.age);
            if (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 120) {
                return { error: "Age must be an integer between 0 and 120." };
            }
            age = parsedAge;
        }
    }

    let hasGender = false;
    let gender = null;
    if (body.gender !== undefined) {
        hasGender = true;
        if (body.gender !== "" && body.gender !== null) {
            const g = String(body.gender).trim();
            if (!GENDERS.includes(g)) {
                return { error: "Invalid gender value." };
            }
            gender = g;
        }
    }

    return { data: { name, phone, address, locale_code, hasAge, age, hasGender, gender } };
});

const validateRoleUpdate = validateBody((body) => {
    const role = String(body.role || "").trim();
    if (!["Patient", "Clinic Staff", "Admin"].includes(role)) {
        return { error: "Valid user ID and role are required." };
    }
    return { data: { role } };
});

// POST /api/auth/register
router.post("/register", validateRegister, async (req, res, next) => {
    try {
        const { name, email, password, phone, address, locale_code } = req.validatedBody;
        const role = "Patient"; // public sign-up never grants Staff/Admin
        const passwordHash = hashPassword(password);
        const [result] = await pool.query(
            `INSERT INTO users (name, email, password_hash, phone, role, address, locale_code)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [name, email, passwordHash, phone, role, address || null, locale_code]
        );

        const user = { user_id: result.insertId, name, email, phone, role, address: address || null, locale_code };
        const token = signToken(user);
        res.status(201).json({ token, user });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "An account with this email already exists." });
        }
        next(err);
    }
});

// POST /api/auth/login
router.post("/login", validateLogin, async (req, res, next) => {
    try {
        const { email, password } = req.validatedBody;

        const [rows] = await pool.query(
            "SELECT user_id, name, email, password_hash, phone, role, address, locale_code FROM users WHERE email = ?",
            [email]
        );
        if (!rows.length || !verifyPassword(password, rows[0].password_hash)) {
            return res.status(401).json({ error: "Invalid email or password." });
        }

        const u = rows[0];
        const user = {
            user_id: u.user_id,
            name: u.name,
            email: u.email,
            phone: u.phone,
            role: u.role,
            address: u.address,
            locale_code: u.locale_code
        };
        const token = signToken(user);
        res.json({ token, user });
    } catch (err) {
        next(err);
    }
});

// GET /api/auth/me
router.get("/me", requireAuth(), async (req, res, next) => {
    try {
        const [rows] = await pool.query(
            `SELECT u.user_id, u.name, u.email, u.phone, u.role, u.address, u.locale_code, u.date_joined,
                    p.age, p.gender
             FROM users u
             LEFT JOIN profiles p ON p.user_id = u.user_id
             WHERE u.user_id = ?`,
            [req.user.user_id]
        );
        if (!rows.length) {
            return res.status(404).json({ error: "User not found." });
        }
        const [{ unreadCount }] = (
            await pool.query(
                "SELECT COUNT(*) AS unreadCount FROM notifications WHERE user_id = ? AND is_read = 0",
                [req.user.user_id]
            )
        )[0];

        res.json({ user: rows[0], unreadCount });
    } catch (err) {
        next(err);
    }
});

// PATCH /api/auth/profile
router.patch("/profile", requireAuth(), validateProfile, async (req, res, next) => {
    try {
        const { name, phone, address, locale_code, hasAge, age, hasGender, gender } = req.validatedBody;

        await pool.query(
            `UPDATE users
             SET name = COALESCE(?, name),
                 phone = COALESCE(?, phone),
                 address = COALESCE(?, address),
                 locale_code = COALESCE(?, locale_code)
             WHERE user_id = ?`,
            [name, phone, address, locale_code, req.user.user_id]
        );

        if (hasAge || hasGender || address !== null) {
            await pool.query(
                `INSERT INTO profiles (user_id, age, gender, village)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    age = IF(?, VALUES(age), age),
                    gender = IF(?, VALUES(gender), gender),
                    village = COALESCE(VALUES(village), village)`,
                [req.user.user_id, age, gender, address, hasAge ? 1 : 0, hasGender ? 1 : 0]
            );
        }

        const [rows] = await pool.query(
            `SELECT u.user_id, u.name, u.email, u.phone, u.role, u.address, u.locale_code,
                    p.age, p.gender
             FROM users u
             LEFT JOIN profiles p ON p.user_id = u.user_id
             WHERE u.user_id = ?`,
            [req.user.user_id]
        );
        res.json({ user: rows[0] });
    } catch (err) {
        next(err);
    }
});

// GET /api/auth/notifications
router.get("/notifications", requireAuth(), async (req, res, next) => {
    try {
        const [rows] = await pool.query(
            "SELECT notif_id, message, type, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY notif_id DESC LIMIT 30",
            [req.user.user_id]
        );
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// PATCH /api/auth/notifications/read-all
router.patch("/notifications/read-all", requireAuth(), async (req, res, next) => {
    try {
        await pool.query("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0", [req.user.user_id]);
        res.json({ updated: true });
    } catch (err) {
        next(err);
    }
});

// GET /api/auth/users (Admin only)
router.get("/users", requireAuth(["Admin"]), async (_req, res, next) => {
    try {
        const [rows] = await pool.query(
            "SELECT user_id, name, email, phone, role, address, date_joined FROM users ORDER BY date_joined DESC"
        );
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// PATCH /api/auth/users/:id/role (Admin only)
router.patch(
    "/users/:id/role",
    requireAuth(["Admin"]),
    validatePositiveIntParam("id", "user ID"),
    validateRoleUpdate,
    async (req, res, next) => {
        try {
            const targetId = req.params.id;
            const { role } = req.validatedBody;
            if (targetId === req.user.user_id) {
                return res.status(400).json({ error: "Cannot change your own admin role." });
            }
            const [result] = await pool.query("UPDATE users SET role = ? WHERE user_id = ?", [role, targetId]);
            if (!result.affectedRows) {
                return res.status(404).json({ error: "User not found." });
            }
            res.json({ user_id: targetId, role });
        } catch (err) {
            next(err);
        }
    }
);

module.exports = router;
