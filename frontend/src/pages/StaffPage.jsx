import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, formatSlotTime, todayISO } from "../lib/api";
import { V } from "../lib/validation";
import { useLanguage } from "../context/LanguageContext";
import StatusMessage from "../components/StatusMessage";
import StatusBadge from "../components/StatusBadge";

export default function StaffPage() {
    const { t } = useLanguage();
    const rejReasonRef = useRef(null);

    const [activeTab, setActiveTab] = useState("requests");
    const [msg, setMsg] = useState({ text: "", kind: "ok" });

    // Requests state
    const [reqFilter, setReqFilter] = useState("Pending");
    const [requests, setRequests] = useState([]);
    const [loadingRequests, setLoadingRequests] = useState(true);
    const [rejectPanel, setRejectPanel] = useState({ open: false, apptId: 0, label: "" });
    const [rejReason, setRejReason] = useState("");
    const [rejError, setRejError] = useState(false);

    // Doctors state
    const [clinics, setClinics] = useState([]);
    const [doctors, setDoctors] = useState([]);
    const [loadingDoctors, setLoadingDoctors] = useState(true);
    const [docId, setDocId] = useState("");
    const [docClinicId, setDocClinicId] = useState("");
    const [docName, setDocName] = useState("");
    const [docSpec, setDocSpec] = useState("");
    const [docExp, setDocExp] = useState("0");
    const [docErrors, setDocErrors] = useState({});

    // Slots state
    const [slots, setSlots] = useState([]);
    const [loadingSlots, setLoadingSlots] = useState(true);
    const [slotId, setSlotId] = useState("");
    const [slotDoctorId, setSlotDoctorId] = useState("");
    const [slotDate, setSlotDate] = useState(todayISO());
    const [slotStart, setSlotStart] = useState("09:00");
    const [slotEnd, setSlotEnd] = useState("09:30");
    const [slotErrors, setSlotErrors] = useState({});
    const [slotFilterDoc, setSlotFilterDoc] = useState("");
    const [slotFilterDate, setSlotFilterDate] = useState("");

    useEffect(() => {
        document.title = "Staff Dashboard - Gram Arogya";
    }, []);

    const loadRequests = useCallback(async (status = reqFilter) => {
        setLoadingRequests(true);
        try {
            const qs = new URLSearchParams({ scope: "staff" });
            if (status) qs.set("status", status);
            const data = await apiFetch(`/api/appointments?${qs.toString()}`);
            setRequests(Array.isArray(data) ? data : []);
        } catch (err) {
            setRequests([]);
            setMsg({ text: err.message, kind: "bad" });
        } finally {
            setLoadingRequests(false);
        }
    }, [reqFilter]);

    const loadClinics = useCallback(async () => {
        try {
            const data = await apiFetch("/api/clinics");
            setClinics(Array.isArray(data) ? data : []);
        } catch {
            setClinics([]);
        }
    }, []);

    const loadDoctors = useCallback(async () => {
        setLoadingDoctors(true);
        try {
            const data = await apiFetch("/api/doctors");
            setDoctors(Array.isArray(data) ? data : []);
        } catch (err) {
            setDoctors([]);
            setMsg({ text: err.message, kind: "bad" });
        } finally {
            setLoadingDoctors(false);
        }
    }, []);

    const loadSlots = useCallback(async (fDoc = slotFilterDoc, fDate = slotFilterDate) => {
        setLoadingSlots(true);
        try {
            const qs = new URLSearchParams({ all: "1" });
            if (fDoc) qs.set("doctor_id", fDoc);
            if (fDate) qs.set("date", fDate);
            const data = await apiFetch(`/api/slots?${qs.toString()}`);
            setSlots(Array.isArray(data) ? data : []);
        } catch (err) {
            setSlots([]);
            setMsg({ text: err.message, kind: "bad" });
        } finally {
            setLoadingSlots(false);
        }
    }, [slotFilterDoc, slotFilterDate]);

    useEffect(() => {
        Promise.all([loadClinics(), loadDoctors(), loadRequests("Pending"), loadSlots("", "")]);
    }, [loadClinics, loadDoctors, loadRequests, loadSlots]);

    const switchTab = (tab) => {
        setActiveTab(tab);
        setMsg({ text: "", kind: "ok" });
    };

    const handleApprove = async (apptId) => {
        try {
            await apiFetch(`/api/appointments/${apptId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status: "Approved", staff_reason: "Confirmed by clinic staff" })
            });
            setMsg({ text: "Appointment approved. Patient has been notified.", kind: "ok" });
            await loadRequests(reqFilter);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const openReject = (appt) => {
        const timeLabel = formatSlotTime(appt.start_time, appt.end_time);
        const label = `${appt.patient_name || "-"} - ${appt.appointment_date} ${timeLabel}`;
        setRejectPanel({ open: true, apptId: appt.appointment_id, label });
        setRejReason("");
        setRejError(false);
        setTimeout(() => rejReasonRef.current?.focus(), 0);
    };

    const handleRejectSubmit = async (e) => {
        e.preventDefault();
        const len = rejReason.trim().length;
        if (len < 5 || len > 200) {
            setRejError(true);
            rejReasonRef.current?.focus();
            return;
        }
        setRejError(false);
        try {
            await apiFetch(`/api/appointments/${rejectPanel.apptId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status: "Rejected", staff_reason: rejReason.trim() })
            });
            setRejectPanel({ open: false, apptId: 0, label: "" });
            setMsg({ text: "Appointment rejected and slot released back to Free.", kind: "ok" });
            await Promise.all([loadRequests(reqFilter), loadSlots(slotFilterDoc, slotFilterDate)]);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const resetDoctorForm = () => {
        setDocId("");
        setDocClinicId("");
        setDocName("");
        setDocSpec("");
        setDocExp("0");
        setDocErrors({});
    };

    const handleDoctorSave = async (e) => {
        e.preventDefault();
        const nextErrors = {
            clinic: !V.req(docClinicId),
            name: !V.name(docName),
            spec: !V.req(docSpec),
            exp: !V.nonNegInt(docExp)
        };
        setDocErrors(nextErrors);
        if (Object.values(nextErrors).some(Boolean)) return;

        const payload = {
            clinic_id: Number(docClinicId),
            doctor_name: docName.trim(),
            specialization: docSpec.trim(),
            experience: Number(docExp)
        };

        try {
            await apiFetch(docId ? `/api/doctors/${Number(docId)}` : "/api/doctors", {
                method: docId ? "PUT" : "POST",
                body: JSON.stringify(payload)
            });
            setMsg({ text: docId ? "Doctor updated." : "Doctor added.", kind: "ok" });
            resetDoctorForm();
            await Promise.all([loadDoctors(), loadSlots(slotFilterDoc, slotFilterDate)]);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const handleDoctorDelete = async (id) => {
        if (!window.confirm("Delete this doctor and their unbooked slots?")) return;
        try {
            await apiFetch(`/api/doctors/${id}`, { method: "DELETE" });
            setMsg({ text: "Doctor removed.", kind: "ok" });
            await Promise.all([loadDoctors(), loadSlots(slotFilterDoc, slotFilterDate)]);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const resetSlotForm = () => {
        setSlotId("");
        setSlotDoctorId("");
        setSlotDate(todayISO());
        setSlotStart("09:00");
        setSlotEnd("09:30");
        setSlotErrors({});
    };

    const handleSlotSave = async (e) => {
        e.preventDefault();
        const nextErrors = {
            doctor: !V.req(slotDoctorId),
            date: !V.dateNotPast(slotDate),
            start: !V.req(slotStart),
            end: !(V.req(slotEnd) && slotEnd > slotStart)
        };
        setSlotErrors(nextErrors);
        if (Object.values(nextErrors).some(Boolean)) return;

        const payload = {
            doctor_id: Number(slotDoctorId),
            appointment_date: slotDate,
            start_time: slotStart,
            end_time: slotEnd
        };

        try {
            await apiFetch(slotId ? `/api/slots/${Number(slotId)}` : "/api/slots", {
                method: slotId ? "PUT" : "POST",
                body: JSON.stringify(payload)
            });
            setMsg({ text: slotId ? "Slot updated." : "Slot added.", kind: "ok" });
            resetSlotForm();
            await loadSlots(slotFilterDoc, slotFilterDate);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const handleSlotDelete = async (id) => {
        if (!window.confirm("Delete this free slot?")) return;
        try {
            await apiFetch(`/api/slots/${id}`, { method: "DELETE" });
            setMsg({ text: "Slot deleted.", kind: "ok" });
            await loadSlots(slotFilterDoc, slotFilterDate);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    return (
        <>
            <h1>{t("staff_title")}</h1>
            <p className="lead">Review appointment requests, manage doctors, and maintain free consultation slots.</p>

            <div className="tabs">
                <button
                    type="button"
                    className={activeTab === "requests" ? "on" : ""}
                    onClick={() => switchTab("requests")}
                >
                    {t("staff_tab_requests")}
                </button>
                <button
                    type="button"
                    className={activeTab === "doctors" ? "on" : ""}
                    onClick={() => switchTab("doctors")}
                >
                    {t("staff_tab_doctors")}
                </button>
                <button
                    type="button"
                    className={activeTab === "slots" ? "on" : ""}
                    onClick={() => switchTab("slots")}
                >
                    {t("staff_tab_slots")}
                </button>
            </div>

            <StatusMessage message={msg.text} kind={msg.kind} />

            {activeTab === "requests" && (
                <section>
                    <div className="filters" style={{ gridTemplateColumns: "1fr auto", maxWidth: "420px", marginBottom: "14px" }}>
                        <select
                            aria-label="Filter by status"
                            value={reqFilter}
                            onChange={(e) => {
                                setReqFilter(e.target.value);
                                loadRequests(e.target.value);
                            }}
                        >
                            <option value="Pending">Pending requests</option>
                            <option value="Approved">Approved</option>
                            <option value="Rejected">Rejected</option>
                            <option value="Cancelled">Cancelled</option>
                            <option value="">All requests</option>
                        </select>
                        <button type="button" className="btn ghost sm" onClick={() => loadRequests(reqFilter)}>
                            Refresh
                        </button>
                    </div>

                    {rejectPanel.open && (
                        <div className="panel">
                            <h2>Reject appointment request</h2>
                            <p className="lead">{rejectPanel.label}</p>
                            <form onSubmit={handleRejectSubmit} noValidate style={{ maxWidth: "520px" }}>
                                <div className={`f${rejError ? " bad" : ""}`}>
                                    <label htmlFor="rej-reason">Rejection reason</label>
                                    <textarea
                                        ref={rejReasonRef}
                                        id="rej-reason"
                                        rows={2}
                                        maxLength={200}
                                        placeholder="Explain why this slot cannot be confirmed (min 5 characters)"
                                        value={rejReason}
                                        onChange={(e) => setRejReason(e.target.value)}
                                    />
                                    <div className="err">Enter a rejection reason (5 to 200 characters).</div>
                                </div>
                                <div className="card-actions">
                                    <button type="submit" className="btn danger sm">
                                        Confirm reject
                                    </button>
                                    <button
                                        type="button"
                                        className="btn ghost sm"
                                        onClick={() => setRejectPanel({ open: false, apptId: 0, label: "" })}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {loadingRequests ? (
                        <div className="empty">Loading appointment requests...</div>
                    ) : !requests.length ? (
                        <div className="empty">No appointments found for this filter.</div>
                    ) : (
                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Patient</th>
                                        <th>Clinic &amp; Doctor</th>
                                        <th>Date &amp; Slot</th>
                                        <th>Reason</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {requests.map((a) => {
                                        const isPending = a.status === "Pending";
                                        return (
                                            <tr key={a.appointment_id}>
                                                <td>
                                                    <strong>{a.patient_name || "-"}</strong>
                                                    <div className="hint">{a.mobile_number || "-"}</div>
                                                </td>
                                                <td>
                                                    {a.clinic_name || "-"}
                                                    <div className="hint">{a.doctor_name || "-"}</div>
                                                </td>
                                                <td>
                                                    {a.appointment_date}
                                                    <div className="hint">{formatSlotTime(a.start_time, a.end_time)}</div>
                                                </td>
                                                <td>
                                                    {a.reason_for_visit}
                                                    {a.staff_reason && <div className="hint">Staff note: {a.staff_reason}</div>}
                                                </td>
                                                <td>
                                                    <StatusBadge status={a.status} />
                                                </td>
                                                <td>
                                                    {isPending ? (
                                                        <div className="inline-actions">
                                                            <button
                                                                type="button"
                                                                className="btn sm"
                                                                onClick={() => handleApprove(a.appointment_id)}
                                                            >
                                                                {t("btn_approve")}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn danger sm"
                                                                onClick={() => openReject(a)}
                                                            >
                                                                {t("btn_reject")}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="hint">Reviewed</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {activeTab === "doctors" && (
                <section>
                    <div className="stack">
                        <form className="card-form" onSubmit={handleDoctorSave} noValidate>
                            <h2>{docId ? "Edit doctor" : "Add doctor"}</h2>
                            <div className="row">
                                <div className={`f${docErrors.clinic ? " bad" : ""}`}>
                                    <label htmlFor="doc-clinic">Clinic</label>
                                    <select
                                        id="doc-clinic"
                                        value={docClinicId}
                                        onChange={(e) => setDocClinicId(e.target.value)}
                                    >
                                        <option value="">Select clinic</option>
                                        {clinics.map((c) => (
                                            <option key={c.clinic_id} value={String(c.clinic_id)}>
                                                {c.name || c.clinic_name}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="err">Choose a clinic.</div>
                                </div>
                                <div className={`f${docErrors.name ? " bad" : ""}`}>
                                    <label htmlFor="doc-name">Doctor name</label>
                                    <input
                                        id="doc-name"
                                        type="text"
                                        placeholder="Dr. Name"
                                        value={docName}
                                        onChange={(e) => setDocName(e.target.value)}
                                    />
                                    <div className="err">{t("err_name")}</div>
                                </div>
                            </div>
                            <div className="row">
                                <div className={`f${docErrors.spec ? " bad" : ""}`}>
                                    <label htmlFor="doc-spec">Specialization</label>
                                    <input
                                        id="doc-spec"
                                        type="text"
                                        placeholder="General Medicine"
                                        value={docSpec}
                                        onChange={(e) => setDocSpec(e.target.value)}
                                    />
                                    <div className="err">Enter specialization.</div>
                                </div>
                                <div className={`f${docErrors.exp ? " bad" : ""}`}>
                                    <label htmlFor="doc-exp">Experience (years)</label>
                                    <input
                                        id="doc-exp"
                                        type="number"
                                        min={0}
                                        max={70}
                                        value={docExp}
                                        onChange={(e) => setDocExp(e.target.value)}
                                    />
                                    <div className="err">Enter valid years (0 to 70).</div>
                                </div>
                            </div>
                            <div className="card-actions">
                                <button type="submit" className="btn sm">
                                    Save doctor
                                </button>
                                {docId && (
                                    <button type="button" className="btn ghost sm" onClick={resetDoctorForm}>
                                        Cancel edit
                                    </button>
                                )}
                            </div>
                        </form>

                        {loadingDoctors ? (
                            <div className="empty">Loading doctors...</div>
                        ) : !doctors.length ? (
                            <div className="empty">No doctors found.</div>
                        ) : (
                            <div className="table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Doctor</th>
                                            <th>Clinic</th>
                                            <th>Specialization</th>
                                            <th>Exp</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {doctors.map((d) => (
                                            <tr key={d.doctor_id}>
                                                <td>{d.name || d.doctor_name}</td>
                                                <td>{d.clinic_name || "-"}</td>
                                                <td>{d.specialization}</td>
                                                <td>{d.experience} yrs</td>
                                                <td>
                                                    <div className="inline-actions">
                                                        <button
                                                            type="button"
                                                            className="btn ghost sm"
                                                            onClick={() => {
                                                                setDocId(String(d.doctor_id));
                                                                setDocClinicId(String(d.clinic_id));
                                                                setDocName(d.name || d.doctor_name);
                                                                setDocSpec(d.specialization);
                                                                setDocExp(String(d.experience));
                                                                setDocErrors({});
                                                            }}
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn danger sm"
                                                            onClick={() => handleDoctorDelete(d.doctor_id)}
                                                        >
                                                            Delete
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {activeTab === "slots" && (
                <section>
                    <div className="stack">
                        <form className="card-form" onSubmit={handleSlotSave} noValidate>
                            <h2>{slotId ? "Edit free slot" : "Add slot"}</h2>
                            <div className="row">
                                <div className={`f${slotErrors.doctor ? " bad" : ""}`}>
                                    <label htmlFor="slot-doctor">Doctor</label>
                                    <select
                                        id="slot-doctor"
                                        value={slotDoctorId}
                                        onChange={(e) => setSlotDoctorId(e.target.value)}
                                    >
                                        <option value="">Select doctor</option>
                                        {doctors.map((d) => (
                                            <option key={d.doctor_id} value={String(d.doctor_id)}>
                                                {d.name || d.doctor_name} ({d.clinic_name || ""})
                                            </option>
                                        ))}
                                    </select>
                                    <div className="err">Choose a doctor.</div>
                                </div>
                                <div className={`f${slotErrors.date ? " bad" : ""}`}>
                                    <label htmlFor="slot-date">Date</label>
                                    <input
                                        id="slot-date"
                                        type="date"
                                        min={todayISO()}
                                        value={slotDate}
                                        onChange={(e) => setSlotDate(e.target.value)}
                                    />
                                    <div className="err">{t("err_date")}</div>
                                </div>
                            </div>
                            <div className="row">
                                <div className={`f${slotErrors.start ? " bad" : ""}`}>
                                    <label htmlFor="slot-start">Start time</label>
                                    <input
                                        id="slot-start"
                                        type="time"
                                        value={slotStart}
                                        onChange={(e) => setSlotStart(e.target.value)}
                                    />
                                    <div className="err">Choose start time.</div>
                                </div>
                                <div className={`f${slotErrors.end ? " bad" : ""}`}>
                                    <label htmlFor="slot-end">End time</label>
                                    <input
                                        id="slot-end"
                                        type="time"
                                        value={slotEnd}
                                        onChange={(e) => setSlotEnd(e.target.value)}
                                    />
                                    <div className="err">End time must be after start time.</div>
                                </div>
                            </div>
                            <div className="card-actions">
                                <button type="submit" className="btn sm">
                                    Save slot
                                </button>
                                {slotId && (
                                    <button type="button" className="btn ghost sm" onClick={resetSlotForm}>
                                        Cancel edit
                                    </button>
                                )}
                            </div>
                        </form>

                        <div>
                            <div className="filter-box">
                                <div className="filters" style={{ gridTemplateColumns: "1fr 1fr auto", marginBottom: 0 }}>
                                    <select
                                        aria-label="Filter slots by doctor"
                                        value={slotFilterDoc}
                                        onChange={(e) => {
                                            setSlotFilterDoc(e.target.value);
                                            loadSlots(e.target.value, slotFilterDate);
                                        }}
                                    >
                                        <option value="">All doctors</option>
                                        {doctors.map((d) => (
                                            <option key={d.doctor_id} value={String(d.doctor_id)}>
                                                {d.name || d.doctor_name} ({d.clinic_name || ""})
                                            </option>
                                        ))}
                                    </select>
                                    <input
                                        type="date"
                                        aria-label="Filter slots by date"
                                        value={slotFilterDate}
                                        onChange={(e) => {
                                            setSlotFilterDate(e.target.value);
                                            loadSlots(slotFilterDoc, e.target.value);
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="btn ghost sm"
                                        onClick={() => {
                                            setSlotFilterDoc("");
                                            setSlotFilterDate("");
                                            loadSlots("", "");
                                        }}
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>

                            {loadingSlots ? (
                                <div className="empty">Loading slots...</div>
                            ) : !slots.length ? (
                                <div className="empty">No upcoming slots match the filter.</div>
                            ) : (
                                <div className="table-wrap">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Doctor</th>
                                                <th>Date</th>
                                                <th>Time</th>
                                                <th>Status</th>
                                                <th>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {slots.map((sl) => {
                                                const isBooked = sl.status === "Booked";
                                                return (
                                                    <tr key={sl.slot_id}>
                                                        <td>{sl.doctor_name || "-"}</td>
                                                        <td>{sl.appointment_date}</td>
                                                        <td>{formatSlotTime(sl.start_time, sl.end_time)}</td>
                                                        <td>
                                                            <StatusBadge status={sl.status} />
                                                        </td>
                                                        <td>
                                                            {isBooked ? (
                                                                <span className="hint">Booked (locked)</span>
                                                            ) : (
                                                                <div className="inline-actions">
                                                                    <button
                                                                        type="button"
                                                                        className="btn ghost sm"
                                                                        onClick={() => {
                                                                            setSlotId(String(sl.slot_id));
                                                                            setSlotDoctorId(String(sl.doctor_id));
                                                                            setSlotDate(sl.appointment_date);
                                                                            setSlotStart(String(sl.start_time).slice(0, 5));
                                                                            setSlotEnd(String(sl.end_time).slice(0, 5));
                                                                            setSlotErrors({});
                                                                        }}
                                                                    >
                                                                        Edit
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="btn danger sm"
                                                                        onClick={() => handleSlotDelete(sl.slot_id)}
                                                                    >
                                                                        Delete
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            )}
        </>
    );
}
