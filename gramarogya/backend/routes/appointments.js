const express = require("express");
const { pool } = require("../db");
const { requireAuth } = require("../auth");
const { isValidISODate, validateBody, validatePositiveIntParam } = require("../middleware/validate");

const router = express.Router();

function todayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

const validateCreateAppointment = validateBody((body) => {
    const rawClinicId = body.clinic_id;
    const rawDoctorId = body.doctor_id;
    const clinicId = rawClinicId !== undefined && rawClinicId !== "" && rawClinicId !== null ? Number(rawClinicId) : null;
    const doctorId = rawDoctorId !== undefined && rawDoctorId !== "" && rawDoctorId !== null ? Number(rawDoctorId) : null;
    const slotId = Number(body.slot_id);
    const appointmentDate = String(body.appointment_date || body.date || "").trim();
    const patientName = String(body.patient_name || "").trim();
    const mobileNumber = String(body.mobile_number || body.patient_phone || "").trim();
    const reason = String(body.reason_for_visit || body.reason || "").trim();

    if (clinicId !== null && (!Number.isInteger(clinicId) || clinicId <= 0)) {
        return { error: "Invalid clinic_id." };
    }
    if (doctorId !== null && (!Number.isInteger(doctorId) || doctorId <= 0)) {
        return { error: "Invalid doctor_id." };
    }
    if (appointmentDate && !isValidISODate(appointmentDate)) {
        return { error: "Invalid appointment_date (YYYY-MM-DD required)." };
    }
    if (
        !Number.isInteger(slotId) || slotId <= 0 ||
        patientName.length < 3 || patientName.length > 150 ||
        !/^[6-9]\d{9}$/.test(mobileNumber) ||
        reason.length < 5 || reason.length > 255
    ) {
        return {
            error: "Valid slot_id, patient_name (min 3 chars), 10-digit mobile_number, and reason_for_visit (5-255 chars) are required."
        };
    }

    return {
        data: { clinicId, doctorId, slotId, appointmentDate, patientName, mobileNumber, reason }
    };
});

const validateStatusUpdate = validateBody((body, req) => {
    const newStatus = String(body.status || "").trim();
    const staffReason = body.staff_reason ? String(body.staff_reason).trim() : null;

    if (!["Approved", "Rejected", "Cancelled"].includes(newStatus)) {
        return { error: "Valid appointment ID and status (Approved, Rejected, Cancelled) are required." };
    }
    if (newStatus === "Rejected" && (!staffReason || staffReason.length < 3)) {
        return { error: "A rejection reason (at least 3 characters) is required." };
    }
    if (staffReason && staffReason.length > 255) {
        return { error: "staff_reason must be 255 characters or fewer." };
    }

    return { data: { newStatus, staffReason } };
});

const validateReschedule = validateBody((body) => {
    const newSlotId = Number(body.new_slot_id);
    if (!Number.isInteger(newSlotId) || newSlotId <= 0) {
        return { error: "Valid appointment ID and new_slot_id are required." };
    }
    return { data: { newSlotId } };
});

// POST /api/appointments - Book an appointment (transactional, prevents duplicate slot booking)
router.post("/", validateCreateAppointment, async (req, res, next) => {
    const { clinicId, doctorId, slotId, appointmentDate, patientName, mobileNumber, reason } = req.validatedBody;

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [slotRows] = await conn.query(
            "SELECT slot_id, doctor_id, clinic_id, appointment_date, start_time, end_time, status FROM time_slots WHERE slot_id = ? FOR UPDATE",
            [slotId]
        );

        if (!slotRows.length) {
            await conn.rollback();
            return res.status(404).json({ error: "Selected time slot does not exist." });
        }

        const slot = slotRows[0];
        if (slot.status !== "Free") {
            await conn.rollback();
            return res.status(409).json({ error: "This time slot is already booked. Please select another slot." });
        }

        if (slot.appointment_date < todayISO()) {
            await conn.rollback();
            return res.status(400).json({ error: "Cannot book a time slot in the past." });
        }

        if (doctorId !== null && slot.doctor_id !== doctorId) {
            await conn.rollback();
            return res.status(400).json({ error: "Selected slot does not belong to the chosen doctor." });
        }
        if (clinicId !== null && slot.clinic_id !== clinicId) {
            await conn.rollback();
            return res.status(400).json({ error: "Selected slot does not belong to the chosen clinic." });
        }
        if (appointmentDate && slot.appointment_date !== appointmentDate) {
            await conn.rollback();
            return res.status(400).json({ error: "Selected slot does not match the chosen appointment_date." });
        }

        const effectiveDate = slot.appointment_date;
        const userId = req.user?.user_id || null;

        // Find or create patient record
        const [patientResult] = await conn.query(
            `INSERT INTO patients (user_id, patient_name, mobile_number)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE
                patient_id = LAST_INSERT_ID(patient_id),
                user_id = COALESCE(user_id, VALUES(user_id))`,
            [userId, patientName, mobileNumber]
        );
        const patientId = patientResult.insertId;

        // Create appointment with initial status Pending
        const [apptResult] = await conn.query(
            `INSERT INTO appointments (patient_id, user_id, clinic_id, doctor_id, slot_id, appointment_date, reason_for_visit, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`,
            [patientId, userId, slot.clinic_id, slot.doctor_id, slot.slot_id, effectiveDate, reason]
        );

        // Mark slot as Booked
        await conn.query("UPDATE time_slots SET status = 'Booked' WHERE slot_id = ?", [slot.slot_id]);

        await conn.commit();

        res.status(201).json({
            appointment_id: apptResult.insertId,
            patient_id: patientId,
            clinic_id: slot.clinic_id,
            doctor_id: slot.doctor_id,
            slot_id: slot.slot_id,
            appointment_date: effectiveDate,
            start_time: slot.start_time,
            end_time: slot.end_time,
            reason_for_visit: reason,
            status: "Pending"
        });
    } catch (err) {
        await conn.rollback();
        next(err);
    } finally {
        conn.release();
    }
});

// GET /api/appointments - Retrieve appointments (patient sees own; staff/admin with ?scope=staff sees all)
router.get("/", requireAuth(), async (req, res, next) => {
    try {
        const isStaff = req.user.role === "Clinic Staff" || req.user.role === "Admin";
        const scopeStaff = req.query.scope === "staff" && isStaff;
        const statusFilter = String(req.query.status || "").trim();

        const conditions = [];
        const params = [];

        if (!scopeStaff) {
            conditions.push("a.user_id = ?");
            params.push(req.user.user_id);
        }
        if (statusFilter) {
            conditions.push("a.status = ?");
            params.push(statusFilter);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const [rows] = await pool.query(
            `SELECT a.appointment_id, a.patient_id, a.user_id, a.clinic_id, a.doctor_id, a.slot_id,
                    a.appointment_date, a.reason_for_visit, a.staff_reason, a.status, a.created_at,
                    p.patient_name, p.mobile_number,
                    c.clinic_name, d.doctor_name,
                    s.start_time, s.end_time
             FROM appointments a
             JOIN patients p ON p.patient_id = a.patient_id
             JOIN clinics c ON c.clinic_id = a.clinic_id
             JOIN doctors d ON d.doctor_id = a.doctor_id
             JOIN time_slots s ON s.slot_id = a.slot_id
             ${whereClause}
             ORDER BY a.appointment_date DESC, a.appointment_id DESC`,
            params
        );
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// GET /api/appointments/:id
router.get("/:id", requireAuth(), validatePositiveIntParam("id", "appointment ID"), async (req, res, next) => {
    try {
        const apptId = req.params.id;

        const [rows] = await pool.query(
            `SELECT a.*, p.patient_name, p.mobile_number, c.clinic_name, d.doctor_name, s.start_time, s.end_time
             FROM appointments a
             JOIN patients p ON p.patient_id = a.patient_id
             JOIN clinics c ON c.clinic_id = a.clinic_id
             JOIN doctors d ON d.doctor_id = a.doctor_id
             JOIN time_slots s ON s.slot_id = a.slot_id
             WHERE a.appointment_id = ?`,
            [apptId]
        );
        if (!rows.length) {
            return res.status(404).json({ error: "Appointment not found." });
        }

        const appt = rows[0];
        const isStaff = req.user.role === "Clinic Staff" || req.user.role === "Admin";
        if (!isStaff && appt.user_id !== req.user.user_id) {
            return res.status(403).json({ error: "Access denied." });
        }
        res.json(appt);
    } catch (err) {
        next(err);
    }
});

// PATCH /api/appointments/:id/status - Approve, Reject (Staff/Admin) or Cancel (Owner/Staff/Admin)
router.patch(
    "/:id/status",
    requireAuth(),
    validatePositiveIntParam("id", "appointment ID"),
    validateStatusUpdate,
    async (req, res, next) => {
        const apptId = req.params.id;
        const { newStatus, staffReason } = req.validatedBody;

        const isStaff = req.user.role === "Clinic Staff" || req.user.role === "Admin";
        if ((newStatus === "Approved" || newStatus === "Rejected") && !isStaff) {
            return res.status(403).json({ error: "Only Clinic Staff or Admin can approve or reject appointments." });
        }

        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [rows] = await conn.query(
                "SELECT appointment_id, user_id, slot_id, appointment_date, status FROM appointments WHERE appointment_id = ? FOR UPDATE",
                [apptId]
            );
            if (!rows.length) {
                await conn.rollback();
                return res.status(404).json({ error: "Appointment not found." });
            }

            const appt = rows[0];
            if (!isStaff && appt.user_id !== req.user.user_id) {
                await conn.rollback();
                return res.status(403).json({ error: "Access denied." });
            }
            if (appt.status === "Rejected" || appt.status === "Cancelled") {
                await conn.rollback();
                return res.status(409).json({ error: `Cannot update an appointment that is already ${appt.status}.` });
            }

            await conn.query(
                "UPDATE appointments SET status = ?, staff_reason = ? WHERE appointment_id = ?",
                [newStatus, staffReason, apptId]
            );

            if (newStatus === "Rejected" || newStatus === "Cancelled") {
                await conn.query("UPDATE time_slots SET status = 'Free' WHERE slot_id = ?", [appt.slot_id]);
            }

            if (appt.user_id && (newStatus === "Approved" || newStatus === "Rejected" || newStatus === "Cancelled")) {
                const notifType =
                    newStatus === "Approved"
                        ? "Approval"
                        : newStatus === "Rejected"
                        ? "Rejection"
                        : "Cancellation";
                const msg =
                    newStatus === "Approved"
                        ? `Your appointment on ${appt.appointment_date} has been Approved.`
                        : newStatus === "Rejected"
                        ? `Your appointment on ${appt.appointment_date} was Rejected: ${staffReason}`
                        : `Your appointment on ${appt.appointment_date} was Cancelled.`;
                await conn.query(
                    "INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)",
                    [appt.user_id, msg, notifType]
                );
            }

            await conn.commit();
            res.json({ appointment_id: apptId, status: newStatus, staff_reason: staffReason });
        } catch (err) {
            await conn.rollback();
            next(err);
        } finally {
            conn.release();
        }
    }
);

// PATCH /api/appointments/:id/reschedule - Reschedule to a new free slot
router.patch(
    "/:id/reschedule",
    requireAuth(),
    validatePositiveIntParam("id", "appointment ID"),
    validateReschedule,
    async (req, res, next) => {
        const apptId = req.params.id;
        const { newSlotId } = req.validatedBody;

        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [apptRows] = await conn.query(
                "SELECT appointment_id, user_id, slot_id, status FROM appointments WHERE appointment_id = ? FOR UPDATE",
                [apptId]
            );
            if (!apptRows.length) {
                await conn.rollback();
                return res.status(404).json({ error: "Appointment not found." });
            }
            const appt = apptRows[0];
            const isStaff = req.user.role === "Clinic Staff" || req.user.role === "Admin";
            if (!isStaff && appt.user_id !== req.user.user_id) {
                await conn.rollback();
                return res.status(403).json({ error: "Access denied." });
            }
            if (appt.status === "Rejected" || appt.status === "Cancelled") {
                await conn.rollback();
                return res.status(409).json({ error: `Cannot reschedule a ${appt.status} appointment.` });
            }

            const [slotRows] = await conn.query(
                "SELECT slot_id, clinic_id, doctor_id, appointment_date, status FROM time_slots WHERE slot_id = ? FOR UPDATE",
                [newSlotId]
            );
            if (!slotRows.length || slotRows[0].status !== "Free") {
                await conn.rollback();
                return res.status(409).json({ error: "Selected new slot is not available." });
            }
            const newSlot = slotRows[0];
            if (newSlot.appointment_date < todayISO()) {
                await conn.rollback();
                return res.status(400).json({ error: "Cannot reschedule to a past slot." });
            }

            await conn.query("UPDATE time_slots SET status = 'Free' WHERE slot_id = ?", [appt.slot_id]);
            await conn.query("UPDATE time_slots SET status = 'Booked' WHERE slot_id = ?", [newSlot.slot_id]);
            await conn.query(
                `UPDATE appointments
                 SET slot_id = ?, clinic_id = ?, doctor_id = ?, appointment_date = ?, status = 'Pending', staff_reason = NULL
                 WHERE appointment_id = ?`,
                [newSlot.slot_id, newSlot.clinic_id, newSlot.doctor_id, newSlot.appointment_date, apptId]
            );
            if (appt.user_id) {
                await conn.query(
                    "INSERT INTO notifications (user_id, message, type) VALUES (?, ?, 'Appointment')",
                    [appt.user_id, `Your appointment has been rescheduled to ${newSlot.appointment_date} and is Pending approval.`]
                );
            }

            await conn.commit();
            res.json({ appointment_id: apptId, slot_id: newSlot.slot_id, appointment_date: newSlot.appointment_date, status: "Pending" });
        } catch (err) {
            await conn.rollback();
            next(err);
        } finally {
            conn.release();
        }
    }
);

module.exports = router;
