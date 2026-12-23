const express = require("express");
const { pool } = require("../db");
const { requireAuth } = require("../auth");
const { validateBody, validatePositiveIntParam } = require("../middleware/validate");

const router = express.Router();

function formatClinicRow(row) {
    const services = String(row.available_services || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    return {
        ...row,
        name: row.clinic_name,
        phone: row.contact_number,
        serviceNames: services
    };
}

const validateClinicBody = validateBody((body) => {
    const clinic_name = String(body.clinic_name || body.name || "").trim();
    const district = String(body.district || "").trim();
    const location = String(body.location || district || "").trim();
    const address = String(body.address || "").trim();
    const contact_number = String(body.contact_number || body.phone || "").trim();
    const timings = String(body.timings || "9:00 AM - 5:00 PM").trim();
    const available_services = Array.isArray(body.available_services)
        ? body.available_services.map((s) => String(s).trim()).filter(Boolean).join(", ")
        : String(body.available_services || "").trim();
    const status = body.status === "Inactive" ? "Inactive" : "Active";

    if (clinic_name.length < 3 || !district || !address || !contact_number) {
        return { error: "Clinic name (min 3 chars), district, address and contact number are required." };
    }
    return { data: { clinic_name, district, location, address, contact_number, timings, available_services, status } };
});

// GET /api/clinics/search?q=...
router.get("/search", async (req, res, next) => {
    try {
        const q = String(req.query.q || "").trim();
        if (!q) {
            const [rows] = await pool.query(
                "SELECT clinic_id, clinic_name, district, location, address, contact_number, timings, available_services, status FROM clinics WHERE status = 'Active' ORDER BY clinic_name ASC"
            );
            return res.json(rows.map(formatClinicRow));
        }

        const like = `%${q.replace(/hubballi/gi, "hub")}%`;
        const rawLike = `%${q}%`;
        const [rows] = await pool.query(
            `SELECT clinic_id, clinic_name, district, location, address, contact_number, timings, available_services, status
             FROM clinics
             WHERE status = 'Active'
               AND (
                   clinic_name LIKE ? OR clinic_name LIKE ?
                   OR district LIKE ?
                   OR location LIKE ? OR location LIKE ?
                   OR address LIKE ? OR address LIKE ?
                   OR available_services LIKE ?
               )
             ORDER BY clinic_name ASC`,
            [rawLike, like, rawLike, rawLike, like, rawLike, like, rawLike]
        );
        res.json(rows.map(formatClinicRow));
    } catch (err) {
        next(err);
    }
});

// GET /api/clinics?district=&q=&all=1
router.get("/", async (req, res, next) => {
    try {
        const district = String(req.query.district || "").trim();
        const q = String(req.query.q || "").trim();
        const includeAll = req.query.all === "1" && req.user?.role === "Admin";

        const conditions = [];
        const params = [];

        if (!includeAll) {
            conditions.push("status = 'Active'");
        }
        if (district) {
            conditions.push("district = ?");
            params.push(district);
        }
        if (q) {
            const rawLike = `%${q}%`;
            conditions.push("(clinic_name LIKE ? OR location LIKE ? OR address LIKE ? OR district LIKE ? OR available_services LIKE ?)");
            params.push(rawLike, rawLike, rawLike, rawLike, rawLike);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const [rows] = await pool.query(
            `SELECT clinic_id, clinic_name, district, location, address, contact_number, timings, available_services, status
             FROM clinics ${whereClause}
             ORDER BY clinic_id ASC`,
            params
        );
        res.json(rows.map(formatClinicRow));
    } catch (err) {
        next(err);
    }
});

// GET /api/clinics/:id
router.get("/:id", validatePositiveIntParam("id", "clinic ID"), async (req, res, next) => {
    try {
        const clinicId = req.params.id;

        const [clinicRows] = await pool.query(
            "SELECT clinic_id, clinic_name, district, location, address, contact_number, timings, available_services, status FROM clinics WHERE clinic_id = ?",
            [clinicId]
        );
        if (!clinicRows.length) {
            return res.status(404).json({ error: "Clinic not found." });
        }

        const clinic = formatClinicRow(clinicRows[0]);

        const [doctors] = await pool.query(
            "SELECT doctor_id, clinic_id, doctor_name, specialization, experience, availability_status FROM doctors WHERE clinic_id = ? ORDER BY doctor_name ASC",
            [clinicId]
        );

        const [slots] = await pool.query(
            `SELECT s.slot_id, s.doctor_id, s.clinic_id, s.appointment_date, s.start_time, s.end_time, s.status, d.doctor_name
             FROM time_slots s
             JOIN doctors d ON d.doctor_id = s.doctor_id
             WHERE s.clinic_id = ? AND s.status = 'Free' AND s.appointment_date >= CURDATE()
             ORDER BY s.appointment_date ASC, s.start_time ASC
             LIMIT 18`,
            [clinicId]
        );

        res.json({
            ...clinic,
            doctors: doctors.map((d) => ({ ...d, name: d.doctor_name })),
            slots
        });
    } catch (err) {
        next(err);
    }
});

// POST /api/clinics (Admin only)
router.post("/", requireAuth(["Admin"]), validateClinicBody, async (req, res, next) => {
    try {
        const { clinic_name, district, location, address, contact_number, timings, available_services, status } = req.validatedBody;

        const [result] = await pool.query(
            `INSERT INTO clinics (clinic_name, district, location, address, contact_number, timings, available_services, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [clinic_name, district, location, address, contact_number, timings, available_services, status]
        );

        const [rows] = await pool.query("SELECT * FROM clinics WHERE clinic_id = ?", [result.insertId]);
        res.status(201).json(formatClinicRow(rows[0]));
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "A clinic with this name already exists." });
        }
        next(err);
    }
});

// PUT /api/clinics/:id (Admin only)
router.put(
    "/:id",
    requireAuth(["Admin"]),
    validatePositiveIntParam("id", "clinic ID"),
    validateClinicBody,
    async (req, res, next) => {
        try {
            const clinicId = req.params.id;
            const { clinic_name, district, location, address, contact_number, timings, available_services, status } = req.validatedBody;

            const [result] = await pool.query(
                `UPDATE clinics
                 SET clinic_name = ?, district = ?, location = ?, address = ?, contact_number = ?, timings = ?, available_services = ?, status = ?
                 WHERE clinic_id = ?`,
                [clinic_name, district, location, address, contact_number, timings, available_services, status, clinicId]
            );

            if (!result.affectedRows) {
                return res.status(404).json({ error: "Clinic not found." });
            }

            const [rows] = await pool.query("SELECT * FROM clinics WHERE clinic_id = ?", [clinicId]);
            res.json(formatClinicRow(rows[0]));
        } catch (err) {
            if (err.code === "ER_DUP_ENTRY") {
                return res.status(409).json({ error: "A clinic with this name already exists." });
            }
            next(err);
        }
    }
);

// DELETE /api/clinics/:id (Admin only)
router.delete(
    "/:id",
    requireAuth(["Admin"]),
    validatePositiveIntParam("id", "clinic ID"),
    async (req, res, next) => {
        try {
            const clinicId = req.params.id;

            const [result] = await pool.query("DELETE FROM clinics WHERE clinic_id = ?", [clinicId]);
            if (!result.affectedRows) {
                return res.status(404).json({ error: "Clinic not found." });
            }
            res.json({ deleted: true, clinic_id: clinicId });
        } catch (err) {
            if (err.code === "ER_ROW_IS_REFERENCED_2") {
                return res.status(409).json({ error: "Cannot delete clinic with existing appointments. Mark it Inactive instead." });
            }
            next(err);
        }
    }
);

module.exports = router;
