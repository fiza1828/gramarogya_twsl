const express = require("express");
const { pool } = require("../db");
const { requireAuth } = require("../auth");
const { isValidISODate, normalizeTime, validateBody, validatePositiveIntParam } = require("../middleware/validate");

const router = express.Router();

const validateSlotBody = validateBody((body) => {
    const doctor_id = Number(body.doctor_id);
    const appointment_date = String(body.appointment_date || body.date || "").trim();
    const start_time = normalizeTime(body.start_time);
    const end_time = normalizeTime(body.end_time);

    if (!Number.isInteger(doctor_id) || doctor_id <= 0 || !isValidISODate(appointment_date) || !start_time || !end_time) {
        return { error: "Valid doctor_id, appointment_date (YYYY-MM-DD), start_time and end_time (HH:MM) are required." };
    }
    if (end_time <= start_time) {
        return { error: "end_time must be after start_time." };
    }
    return { data: { doctor_id, appointment_date, start_time, end_time } };
});

// GET /api/slots?doctor_id=&date=&all=1
router.get("/", async (req, res, next) => {
    try {
        const rawDoctorId = req.query.doctor_id !== undefined ? String(req.query.doctor_id).trim() : "";
        const rawDate = req.query.date !== undefined ? String(req.query.date).trim() : "";
        const includeAll = req.query.all === "1" && (req.user?.role === "Clinic Staff" || req.user?.role === "Admin");

        const conditions = [];
        const params = [];

        if (!includeAll) {
            conditions.push("s.status = 'Free'");
        }
        if (rawDoctorId !== "") {
            const doctorId = Number(rawDoctorId);
            if (!Number.isInteger(doctorId) || doctorId <= 0) {
                return res.status(400).json({ error: "Invalid doctor_id." });
            }
            conditions.push("s.doctor_id = ?");
            params.push(doctorId);
        }
        if (rawDate !== "") {
            if (!isValidISODate(rawDate)) {
                return res.status(400).json({ error: "Invalid date format (YYYY-MM-DD required)." });
            }
            conditions.push("s.appointment_date = ?");
            params.push(rawDate);
        } else if (!includeAll) {
            conditions.push("s.appointment_date >= CURDATE()");
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const [rows] = await pool.query(
            `SELECT s.slot_id, s.doctor_id, s.clinic_id, s.appointment_date, s.start_time, s.end_time, s.status,
                    d.doctor_name, c.clinic_name
             FROM time_slots s
             JOIN doctors d ON d.doctor_id = s.doctor_id
             JOIN clinics c ON c.clinic_id = s.clinic_id
             ${whereClause}
             ORDER BY s.appointment_date ASC, s.start_time ASC`,
            params
        );
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// POST /api/slots (Clinic Staff / Admin)
router.post("/", requireAuth(["Clinic Staff", "Admin"]), validateSlotBody, async (req, res, next) => {
    try {
        const { doctor_id, appointment_date, start_time, end_time } = req.validatedBody;

        const [docRows] = await pool.query("SELECT clinic_id FROM doctors WHERE doctor_id = ?", [doctor_id]);
        if (!docRows.length) {
            return res.status(404).json({ error: "Doctor not found." });
        }

        const [result] = await pool.query(
            "INSERT INTO time_slots (doctor_id, clinic_id, appointment_date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, 'Free')",
            [doctor_id, docRows[0].clinic_id, appointment_date, start_time, end_time]
        );
        const [rows] = await pool.query("SELECT * FROM time_slots WHERE slot_id = ?", [result.insertId]);
        res.status(201).json(rows[0]);
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "A slot at this date and start time already exists for this doctor." });
        }
        next(err);
    }
});

// PUT /api/slots/:id (Clinic Staff / Admin)
router.put(
    "/:id",
    requireAuth(["Clinic Staff", "Admin"]),
    validatePositiveIntParam("id", "slot ID"),
    validateSlotBody,
    async (req, res, next) => {
        try {
            const slotId = req.params.id;
            const { doctor_id, appointment_date, start_time, end_time } = req.validatedBody;

            const [docRows] = await pool.query("SELECT clinic_id FROM doctors WHERE doctor_id = ?", [doctor_id]);
            if (!docRows.length) return res.status(404).json({ error: "Doctor not found." });

            const [result] = await pool.query(
                "UPDATE time_slots SET doctor_id = ?, clinic_id = ?, appointment_date = ?, start_time = ?, end_time = ? WHERE slot_id = ? AND status = 'Free'",
                [doctor_id, docRows[0].clinic_id, appointment_date, start_time, end_time, slotId]
            );
            if (!result.affectedRows) {
                return res.status(409).json({ error: "Only Free slots can be edited." });
            }
            const [rows] = await pool.query("SELECT * FROM time_slots WHERE slot_id = ?", [slotId]);
            res.json(rows[0]);
        } catch (err) {
            if (err.code === "ER_DUP_ENTRY") {
                return res.status(409).json({ error: "A slot at this date and start time already exists for this doctor." });
            }
            next(err);
        }
    }
);

// DELETE /api/slots/:id (Clinic Staff / Admin)
router.delete(
    "/:id",
    requireAuth(["Clinic Staff", "Admin"]),
    validatePositiveIntParam("id", "slot ID"),
    async (req, res, next) => {
        try {
            const slotId = req.params.id;
            const [result] = await pool.query("DELETE FROM time_slots WHERE slot_id = ? AND status = 'Free'", [slotId]);
            if (!result.affectedRows) {
                return res.status(409).json({ error: "Only Free slots can be deleted." });
            }
            res.json({ deleted: true, slot_id: slotId });
        } catch (err) {
            next(err);
        }
    }
);

module.exports = router;
