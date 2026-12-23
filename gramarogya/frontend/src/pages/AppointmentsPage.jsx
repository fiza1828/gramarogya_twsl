import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch, formatSlotTime, todayISO } from "../lib/api";
import { V, sanitizePhoneInput } from "../lib/validation";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import StatusMessage from "../components/StatusMessage";
import StatusBadge from "../components/StatusBadge";

export default function AppointmentsPage() {
    const { user, setUser, setUnreadCount } = useAuth();
    const { t } = useLanguage();
    const rsDateRef = useRef(null);

    const [activeTab, setActiveTab] = useState("upcoming");
    const [appointments, setAppointments] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [loadingAppts, setLoadingAppts] = useState(true);
    const [loadingNotifs, setLoadingNotifs] = useState(true);
    const [msg, setMsg] = useState({ text: "", kind: "ok" });

    // Reschedule panel state
    const [rsPanel, setRsPanel] = useState({ open: false, apptId: 0, doctorId: 0, label: "" });
    const [rsDate, setRsDate] = useState(todayISO());
    const [rsSlots, setRsSlots] = useState([]);
    const [rsSlotId, setRsSlotId] = useState("");
    const [rsErrors, setRsErrors] = useState({});

    // Profile state
    const [pfName, setPfName] = useState("");
    const [pfPhone, setPfPhone] = useState("");
    const [pfAge, setPfAge] = useState("");
    const [pfGender, setPfGender] = useState("");
    const [pfVillage, setPfVillage] = useState("");
    const [pfErrors, setPfErrors] = useState({});

    useEffect(() => {
        document.title = "My Appointments - Gram Arogya";
    }, []);

    useEffect(() => {
        if (user) {
            setPfName(user.name || "");
            setPfPhone(user.phone || "");
            setPfAge(user.age !== null && user.age !== undefined ? String(user.age) : "");
            setPfGender(user.gender || "");
            setPfVillage(user.address || "");
        }
    }, [user]);

    const loadAppointments = useCallback(async () => {
        setLoadingAppts(true);
        try {
            const data = await apiFetch("/api/appointments");
            setAppointments(Array.isArray(data) ? data : []);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        } finally {
            setLoadingAppts(false);
        }
    }, []);

    const loadNotifications = useCallback(async () => {
        setLoadingNotifs(true);
        try {
            const data = await apiFetch("/api/auth/notifications");
            const list = Array.isArray(data) ? data : [];
            setNotifications(list);
            setUnreadCount(list.filter((n) => !n.is_read).length);
        } catch (err) {
            setNotifications([]);
            setMsg((prev) => prev.text ? prev : { text: err.message, kind: "bad" });
        } finally {
            setLoadingNotifs(false);
        }
    }, [setUnreadCount]);

    useEffect(() => {
        Promise.all([loadAppointments(), loadNotifications()]);
    }, [loadAppointments, loadNotifications]);

    const loadRescheduleSlots = useCallback(async (docId, dateVal) => {
        setRsSlots([]);
        setRsSlotId("");
        if (!docId || !dateVal || !V.dateNotPast(dateVal)) return;
        try {
            const data = await apiFetch(
                `/api/slots?doctor_id=${encodeURIComponent(docId)}&date=${encodeURIComponent(dateVal)}`
            );
            setRsSlots(Array.isArray(data) ? data : []);
        } catch {
            setRsSlots([]);
        }
    }, []);

    const openReschedule = async (appt) => {
        const today = todayISO();
        const label = `${appt.clinic_name || "-"} - ${appt.doctor_name || "-"}`;
        setRsPanel({ open: true, apptId: appt.appointment_id, doctorId: appt.doctor_id, label });
        setRsDate(today);
        setRsErrors({});
        await loadRescheduleSlots(appt.doctor_id, today);
        setTimeout(() => rsDateRef.current?.focus(), 0);
    };

    const handleCancel = async (appointmentId) => {
        if (!window.confirm("Cancel this appointment? The time slot will be released.")) return;
        try {
            await apiFetch(`/api/appointments/${appointmentId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status: "Cancelled" })
            });
            setMsg({ text: "Appointment cancelled and slot released.", kind: "ok" });
            await Promise.all([loadAppointments(), loadNotifications()]);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const handleRescheduleSubmit = async (e) => {
        e.preventDefault();
        const okDate = V.dateNotPast(rsDate);
        const okSlot = V.req(rsSlotId);
        setRsErrors({ date: !okDate, slot: !okSlot });
        if (!okDate || !okSlot) return;

        try {
            await apiFetch(`/api/appointments/${rsPanel.apptId}/reschedule`, {
                method: "PATCH",
                body: JSON.stringify({ new_slot_id: Number(rsSlotId) })
            });
            setRsPanel((prev) => ({ ...prev, open: false }));
            setMsg({ text: "Appointment rescheduled. Status is now Pending approval.", kind: "ok" });
            await Promise.all([loadAppointments(), loadNotifications()]);
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await apiFetch("/api/auth/notifications/read-all", { method: "PATCH" });
            await loadNotifications();
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const handleProfileSave = async (e) => {
        e.preventDefault();
        const okName = V.name(pfName);
        const okPhone = V.phone(pfPhone);
        setPfErrors({ name: !okName, phone: !okPhone });
        if (!okName || !okPhone) return;

        try {
            const data = await apiFetch("/api/auth/profile", {
                method: "PATCH",
                body: JSON.stringify({
                    name: pfName.trim(),
                    phone: pfPhone.trim(),
                    address: pfVillage.trim(),
                    age: pfAge === "" ? null : Number(pfAge),
                    gender: pfGender === "" ? null : pfGender
                })
            });
            if (data?.user) setUser(data.user);
            setMsg({ text: "Profile updated.", kind: "ok" });
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const today = todayISO();
    const upcoming = appointments.filter(
        (a) => (a.status === "Pending" || a.status === "Approved") && a.appointment_date >= today
    );
    const history = appointments.filter(
        (a) => a.status === "Rejected" || a.status === "Cancelled" || a.appointment_date < today
    );

    const renderTable = (rows, allowActions) => {
        if (!rows.length) {
            return <div className="empty">{t("appts_empty", "No appointments found.")}</div>;
        }
        return (
            <div className="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Clinic</th>
                            <th>Doctor</th>
                            <th>Date</th>
                            <th>Time</th>
                            <th>Reason</th>
                            <th>Status</th>
                            <th>{allowActions ? "Actions" : "Notes"}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((a) => (
                            <tr key={a.appointment_id}>
                                <td>{a.clinic_name || "-"}</td>
                                <td>{a.doctor_name || "-"}</td>
                                <td>{a.appointment_date}</td>
                                <td>{formatSlotTime(a.start_time, a.end_time)}</td>
                                <td>
                                    {a.reason_for_visit}
                                    {allowActions && a.staff_reason && (
                                        <div className="hint">Note: {a.staff_reason}</div>
                                    )}
                                </td>
                                <td>
                                    <StatusBadge status={a.status} />
                                </td>
                                <td>
                                    {allowActions ? (
                                        <div className="inline-actions">
                                            <button
                                                type="button"
                                                className="btn ghost sm"
                                                onClick={() => openReschedule(a)}
                                            >
                                                {t("btn_reschedule", "Reschedule")}
                                            </button>
                                            <button
                                                type="button"
                                                className="btn danger sm"
                                                onClick={() => handleCancel(a.appointment_id)}
                                            >
                                                {t("btn_cancel", "Cancel")}
                                            </button>
                                        </div>
                                    ) : (
                                        a.staff_reason || "-"
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    return (
        <>
            <div className="section-head">
                <h1>{t("appts_title")}</h1>
                <Link className="btn sm" to="/book">
                    {t("nav_book")}
                </Link>
            </div>

            <div className="tabs">
                <button
                    type="button"
                    className={activeTab === "upcoming" ? "on" : ""}
                    onClick={() => setActiveTab("upcoming")}
                >
                    {t("appts_upcoming")}
                </button>
                <button
                    type="button"
                    className={activeTab === "history" ? "on" : ""}
                    onClick={() => setActiveTab("history")}
                >
                    {t("appts_history")}
                </button>
                <button
                    type="button"
                    className={activeTab === "notifications" ? "on" : ""}
                    onClick={() => setActiveTab("notifications")}
                >
                    {t("appts_notifications")}
                </button>
                <button
                    type="button"
                    className={activeTab === "profile" ? "on" : ""}
                    onClick={() => setActiveTab("profile")}
                >
                    {t("appts_profile")}
                </button>
            </div>

            <StatusMessage message={msg.text} kind={msg.kind} />

            {rsPanel.open && (
                <section className="panel">
                    <h2>Reschedule appointment</h2>
                    <p className="lead">{rsPanel.label}</p>
                    <form onSubmit={handleRescheduleSubmit} noValidate style={{ maxWidth: "520px" }}>
                        <div className="row">
                            <div className={`f${rsErrors.date ? " bad" : ""}`}>
                                <label htmlFor="rs-date">{t("lbl_date")}</label>
                                <input
                                    ref={rsDateRef}
                                    type="date"
                                    id="rs-date"
                                    min={today}
                                    value={rsDate}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setRsDate(val);
                                        setRsErrors((prev) => ({ ...prev, date: !V.dateNotPast(val) }));
                                        loadRescheduleSlots(rsPanel.doctorId, val);
                                    }}
                                />
                                <div className="err">{t("err_date")}</div>
                            </div>
                            <div className={`f${rsErrors.slot ? " bad" : ""}`}>
                                <label htmlFor="rs-slot">{t("lbl_slot")}</label>
                                <select
                                    id="rs-slot"
                                    value={rsSlotId}
                                    onChange={(e) => {
                                        setRsSlotId(e.target.value);
                                        setRsErrors((prev) => ({ ...prev, slot: !V.req(e.target.value) }));
                                    }}
                                >
                                    {!V.dateNotPast(rsDate) ? (
                                        <option value="">{t("err_date")}</option>
                                    ) : !rsSlots.length ? (
                                        <option value="">{t("opt_no_free_slots")}</option>
                                    ) : (
                                        <>
                                            <option value="">{t("opt_select_slot")}</option>
                                            {rsSlots.map((s) => (
                                                <option key={s.slot_id} value={String(s.slot_id)}>
                                                    {formatSlotTime(s.start_time, s.end_time)}
                                                </option>
                                            ))}
                                        </>
                                    )}
                                </select>
                                <div className="err">{t("err_slot")}</div>
                            </div>
                        </div>
                        <div className="card-actions">
                            <button type="submit" className="btn sm">
                                Confirm reschedule
                            </button>
                            <button
                                type="button"
                                className="btn ghost sm"
                                onClick={() => setRsPanel((prev) => ({ ...prev, open: false }))}
                            >
                                Close
                            </button>
                        </div>
                    </form>
                </section>
            )}

            {activeTab === "upcoming" && (
                <section>
                    {loadingAppts ? <div className="empty">Loading appointments...</div> : renderTable(upcoming, true)}
                </section>
            )}

            {activeTab === "history" && (
                <section>
                    {loadingAppts ? <div className="empty">Loading history...</div> : renderTable(history, false)}
                </section>
            )}

            {activeTab === "notifications" && (
                <section>
                    <div className="section-head" style={{ marginBottom: "12px" }}>
                        <h2>{t("appts_notifications")}</h2>
                        <button type="button" className="btn ghost sm" onClick={handleMarkAllRead}>
                            {t("btn_mark_read")}
                        </button>
                    </div>
                    {loadingNotifs ? (
                        <div className="empty">Loading notifications...</div>
                    ) : !notifications.length ? (
                        <div className="empty">No notifications yet.</div>
                    ) : (
                        <div>
                            {notifications.map((n) => (
                                <div key={n.notif_id} className={`notif-item${n.is_read ? "" : " unread"}`}>
                                    <div>
                                        <div>
                                            <strong>Update:</strong> {n.message}
                                        </div>
                                        <div className="notif-meta">
                                            {new Date(n.created_at).toLocaleString()}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {activeTab === "profile" && (
                <section>
                    <form className="card-form" onSubmit={handleProfileSave} noValidate>
                        <h2>{t("appts_profile")}</h2>
                        <div className="row">
                            <div className={`f${pfErrors.name ? " bad" : ""}`}>
                                <label htmlFor="pf-name">{t("lbl_full_name")}</label>
                                <input
                                    id="pf-name"
                                    type="text"
                                    value={pfName}
                                    onChange={(e) => setPfName(e.target.value)}
                                />
                                <div className="err">{t("err_name")}</div>
                            </div>
                            <div className={`f${pfErrors.phone ? " bad" : ""}`}>
                                <label htmlFor="pf-phone">{t("lbl_mobile")}</label>
                                <input
                                    id="pf-phone"
                                    type="tel"
                                    inputMode="numeric"
                                    maxLength={10}
                                    value={pfPhone}
                                    onChange={(e) => setPfPhone(sanitizePhoneInput(e.target.value))}
                                />
                                <div className="err">{t("err_phone")}</div>
                            </div>
                        </div>
                        <div className="row-3">
                            <div className="f">
                                <label htmlFor="pf-age">Age</label>
                                <input
                                    id="pf-age"
                                    type="number"
                                    min={0}
                                    max={120}
                                    value={pfAge}
                                    onChange={(e) => setPfAge(e.target.value)}
                                />
                            </div>
                            <div className="f">
                                <label htmlFor="pf-gender">Gender</label>
                                <select id="pf-gender" value={pfGender} onChange={(e) => setPfGender(e.target.value)}>
                                    <option value="">Select gender</option>
                                    <option value="Female">Female</option>
                                    <option value="Male">Male</option>
                                    <option value="Other">Other</option>
                                    <option value="Prefer not to say">Prefer not to say</option>
                                </select>
                            </div>
                            <div className="f">
                                <label htmlFor="pf-village">Village / Address</label>
                                <input
                                    id="pf-village"
                                    type="text"
                                    maxLength={120}
                                    value={pfVillage}
                                    onChange={(e) => setPfVillage(e.target.value)}
                                />
                            </div>
                        </div>
                        <button type="submit" className="btn">
                            {t("btn_save_profile")}
                        </button>
                    </form>
                </section>
            )}
        </>
    );
}
