const express = require("express");
const { pool } = require("../db");
const { requireAuth } = require("../auth");
const { validateBody, validatePositiveIntParam } = require("../middleware/validate");

const router = express.Router();

const validateDoctorBody = validateBody((body) => {
    const clinic_id = Number(body.clinic_id);
    const doctor_name = String(body.doctor_name || body.name || "").trim();
    const specialization = String(body.specialization || "").trim();
    const experience = Number(body.experience ?? 0);
    const availability_status = body.availability_status === "Unavailable" ? "Unavailable" : "Available";

    if (!Number.isInteger(clinic_id) || clinic_id <= 0 || doctor_name.length < 3 || !specialization) {
        return { error: "Valid clinic_id, doctor_name (min 3 chars) and specialization are required." };
    }
    if (!Number.isInteger(experience) || experience < 0 || experience > 70) {
        return { error: "experience must be an integer between 0 and 70." };
    }
    return { data: { clinic_id, doctor_name, specialization, experience, availability_status } };
});

// GET /api/doctors?clinic_id=
router.get("/", async (req, res, next) => {
    try {
        const rawClinicId = req.query.clinic_id !== undefined ? String(req.query.clinic_id).trim() : "";
        let clinicId = null;
        if (rawClinicId !== "") {
            clinicId = Number(rawClinicId);
            if (!Number.isInteger(clinicId) || clinicId <= 0) {
                return res.status(400).json({ error: "Invalid clinic_id." });
            }
        }

        const sql = clinicId
            ? `SELECT d.doctor_id, d.clinic_id, d.doctor_name, d.specialization, d.experience, d.availability_status, c.clinic_name
               FROM doctors d
               JOIN clinics c ON c.clinic_id = d.clinic_id
               WHERE d.clinic_id = ?
               ORDER BY d.doctor_name ASC`
            : `SELECT d.doctor_id, d.clinic_id, d.doctor_name, d.specialization, d.experience, d.availability_status, c.clinic_name
               FROM doctors d
               JOIN clinics c ON c.clinic_id = d.clinic_id
               ORDER BY d.doctor_name ASC`;

        const [rows] = await pool.query(sql, clinicId ? [clinicId] : []);
        res.json(rows.map((d) => ({ ...d, name: d.doctor_name })));
    } catch (err) {
        next(err);
    }
});

// POST /api/doctors (Clinic Staff / Admin)
router.post("/", requireAuth(["Clinic Staff", "Admin"]), validateDoctorBody, async (req, res, next) => {
    try {
        const { clinic_id, doctor_name, specialization, experience, availability_status } = req.validatedBody;

        const [result] = await pool.query(
            "INSERT INTO doctors (clinic_id, doctor_name, specialization, experience, availability_status) VALUES (?, ?, ?, ?, ?)",
            [clinic_id, doctor_name, specialization, experience, availability_status]
        );
        const [rows] = await pool.query("SELECT * FROM doctors WHERE doctor_id = ?", [result.insertId]);
        res.status(201).json({ ...rows[0], name: rows[0].doctor_name });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Doctor already exists at this clinic." });
        }
        if (err.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(404).json({ error: "Selected clinic does not exist." });
        }
        next(err);
    }
});

// PUT /api/doctors/:id (Clinic Staff / Admin)
router.put(
    "/:id",
    requireAuth(["Clinic Staff", "Admin"]),
    validatePositiveIntParam("id", "doctor ID"),
    validateDoctorBody,
    async (req, res, next) => {
        try {
            const doctorId = req.params.id;
            const { clinic_id, doctor_name, specialization, experience, availability_status } = req.validatedBody;

            const [result] = await pool.query(
                "UPDATE doctors SET clinic_id = ?, doctor_name = ?, specialization = ?, experience = ?, availability_status = ? WHERE doctor_id = ?",
                [clinic_id, doctor_name, specialization, experience, availability_status, doctorId]
            );
            if (!result.affectedRows) {
                return res.status(404).json({ error: "Doctor not found." });
            }
            const [rows] = await pool.query("SELECT * FROM doctors WHERE doctor_id = ?", [doctorId]);
            res.json({ ...rows[0], name: rows[0].doctor_name });
        } catch (err) {
            if (err.code === "ER_DUP_ENTRY") {
                return res.status(409).json({ error: "Doctor already exists at this clinic." });
            }
            if (err.code === "ER_NO_REFERENCED_ROW_2") {
                return res.status(404).json({ error: "Selected clinic does not exist." });
            }
            next(err);
        }
    }
);

// DELETE /api/doctors/:id (Clinic Staff / Admin)
router.delete(
    "/:id",
    requireAuth(["Clinic Staff", "Admin"]),
    validatePositiveIntParam("id", "doctor ID"),
    async (req, res, next) => {
        try {
            const doctorId = req.params.id;
            const [result] = await pool.query("DELETE FROM doctors WHERE doctor_id = ?", [doctorId]);
            if (!result.affectedRows) {
                return res.status(404).json({ error: "Doctor not found." });
            }
            res.json({ deleted: true, doctor_id: doctorId });
        } catch (err) {
            if (err.code === "ER_ROW_IS_REFERENCED_2") {
                return res.status(409).json({ error: "Cannot delete doctor with existing appointments." });
            }
            next(err);
        }
    }
);

module.exports = router;
