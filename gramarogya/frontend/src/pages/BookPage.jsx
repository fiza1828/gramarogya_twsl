import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { apiFetch, formatSlotTime, todayISO } from "../lib/api";
import { V, sanitizePhoneInput } from "../lib/validation";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import StatusMessage from "../components/StatusMessage";

export default function BookPage() {
    const { user, isLoggedIn } = useAuth();
    const { t } = useLanguage();
    const location = useLocation();
    const formRef = useRef(null);

    const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
    const preClinic = searchParams.get("clinic") || "";
    const preDoctor = searchParams.get("doctor") || "";
    const preDate = searchParams.get("date") || "";
    const preSlot = searchParams.get("slot") || "";

    const today = todayISO();

    const [allClinics, setAllClinics] = useState([]);
    const [doctors, setDoctors] = useState([]);
    const [slots, setSlots] = useState([]);
    const [loadingDoctors, setLoadingDoctors] = useState(false);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [doctorsError, setDoctorsError] = useState(false);
    const [slotsError, setSlotsError] = useState(false);

    const [city, setCity] = useState("");
    const [clinicId, setClinicId] = useState("");
    const [doctorId, setDoctorId] = useState("");
    const [dateVal, setDateVal] = useState(preDate && preDate >= today ? preDate : today);
    const [slotId, setSlotId] = useState("");
    const [patientName, setPatientName] = useState("");
    const [mobileNumber, setMobileNumber] = useState("");
    const [reason, setReason] = useState("");

    const [errors, setErrors] = useState({});
    const [msg, setMsg] = useState({ text: "", kind: "ok" });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        document.title = "Book Appointment - Gram Arogya";
    }, []);

    useEffect(() => {
        if (user) {
            setPatientName((prev) => prev || user.name || "");
            setMobileNumber((prev) => prev || user.phone || "");
        }
    }, [user]);

    const fetchFreeSlots = useCallback(async (docId, dateStr, preferredSlot = "") => {
        setSlots([]);
        setSlotId("");
        setSlotsError(false);

        if (!docId || !dateStr || !V.dateNotPast(dateStr)) {
            return;
        }
        setLoadingSlots(true);
        try {
            const data = await apiFetch(
                `/api/slots?doctor_id=${encodeURIComponent(docId)}&date=${encodeURIComponent(dateStr)}`
            );
            const list = Array.isArray(data) ? data : [];
            setSlots(list);
            if (preferredSlot && list.some((s) => String(s.slot_id) === String(preferredSlot))) {
                setSlotId(String(preferredSlot));
            }
        } catch {
            setSlots([]);
            setSlotsError(true);
        } finally {
            setLoadingSlots(false);
        }
    }, []);

    const fetchDoctors = useCallback(
        async (cId, preferredDoctor = "", preferredDate = "", preferredSlot = "") => {
            setDoctors([]);
            setDoctorId("");
            setSlots([]);
            setSlotId("");
            setDoctorsError(false);

            if (!cId) return;
            setLoadingDoctors(true);
            try {
                const data = await apiFetch(`/api/doctors?clinic_id=${encodeURIComponent(cId)}`);
                const list = Array.isArray(data) ? data : [];
                setDoctors(list);
                if (preferredDoctor && list.some((d) => String(d.doctor_id) === String(preferredDoctor))) {
                    setDoctorId(String(preferredDoctor));
                    await fetchFreeSlots(preferredDoctor, preferredDate, preferredSlot);
                }
            } catch {
                setDoctors([]);
                setDoctorsError(true);
            } finally {
                setLoadingDoctors(false);
            }
        },
        [fetchFreeSlots]
    );

    useEffect(() => {
        let active = true;
        async function loadInitialClinics() {
            try {
                const data = await apiFetch("/api/clinics");
                if (!active) return;
                if (!Array.isArray(data) || !data.length) {
                    setMsg({ text: "No active clinics found.", kind: "bad" });
                    return;
                }
                setAllClinics(data);

                if (preClinic) {
                    const matched = data.find((c) => String(c.clinic_id) === String(preClinic));
                    if (matched) {
                        setCity(matched.location || "");
                        setClinicId(String(matched.clinic_id));
                        const initialDate = preDate && preDate >= today ? preDate : today;
                        await fetchDoctors(String(matched.clinic_id), preDoctor, initialDate, preSlot);
                    }
                }
            } catch (err) {
                if (!active) return;
                setMsg({
                    text: `Could not load clinics: ${err.message}. Ensure the Node.js backend and MySQL are running.`,
                    kind: "bad"
                });
            }
        }
        loadInitialClinics();
        return () => {
            active = false;
        };
    }, [preClinic, preDoctor, preDate, preSlot, today, fetchDoctors]);

    const cities = useMemo(
        () => [...new Set(allClinics.map((c) => c.location).filter(Boolean))].sort(),
        [allClinics]
    );

    const cityClinics = useMemo(
        () => (city ? allClinics.filter((c) => c.location === city) : []),
        [allClinics, city]
    );

    const handleCityChange = (nextCity) => {
        setCity(nextCity);
        setClinicId("");
        setDoctors([]);
        setDoctorId("");
        setSlots([]);
        setSlotId("");
    };

    const handleClinicChange = (nextClinicId) => {
        setClinicId(nextClinicId);
        setErrors((prev) => ({ ...prev, clinicId: !V.req(nextClinicId) }));
        fetchDoctors(nextClinicId);
    };

    const handleDoctorChange = (nextDoctorId) => {
        setDoctorId(nextDoctorId);
        setErrors((prev) => ({ ...prev, doctorId: !V.req(nextDoctorId) }));
        fetchFreeSlots(nextDoctorId, dateVal);
    };

    const handleDateChange = (nextDate) => {
        setDateVal(nextDate);
        setErrors((prev) => ({ ...prev, dateVal: !V.dateNotPast(nextDate) }));
        fetchFreeSlots(doctorId, nextDate);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMsg({ text: "", kind: "ok" });

        const nextErrors = {
            clinicId: !V.req(clinicId),
            doctorId: !V.req(doctorId),
            dateVal: !V.dateNotPast(dateVal),
            slotId: !V.req(slotId),
            patientName: !V.name(patientName),
            mobileNumber: !V.phone(mobileNumber),
            reason: !V.reason(reason)
        };
        setErrors(nextErrors);

        if (Object.values(nextErrors).some(Boolean)) {
            setTimeout(() => {
                const bad = formRef.current?.querySelector(".f.bad input, .f.bad select, .f.bad textarea");
                bad?.focus();
            }, 0);
            return;
        }

        setSubmitting(true);
        try {
            await apiFetch("/api/appointments", {
                method: "POST",
                body: JSON.stringify({
                    clinic_id: Number(clinicId),
                    doctor_id: Number(doctorId),
                    slot_id: Number(slotId),
                    appointment_date: dateVal,
                    patient_name: patientName.trim(),
                    mobile_number: mobileNumber.trim(),
                    reason_for_visit: reason.trim()
                })
            });
            setMsg({ text: "Appointment requested and saved as Pending.", kind: "ok" });
            setReason("");
            setErrors({});
            await fetchFreeSlots(doctorId, dateVal);
        } catch (err) {
            setMsg({ text: err.message || "Failed to book appointment.", kind: "bad" });
            await fetchFreeSlots(doctorId, dateVal);
        } finally {
            setSubmitting(false);
        }
    };

    const loginNext = encodeURIComponent(`${location.pathname}${location.search}`);

    return (
        <>
            <h1>{t("book_title")}</h1>
            <p className="lead">{t("book_lead")}</p>

            {!isLoggedIn && (
                <StatusMessage kind="info">
                    Please <Link to={`/login?next=${loginNext}`}>login or register</Link> to submit an appointment request.
                </StatusMessage>
            )}

            <StatusMessage message={msg.text} kind={msg.kind} />

            <div className="row">
                <form ref={formRef} className="card-form" onSubmit={handleSubmit} noValidate>
                    <div className="f">
                        <label htmlFor="bcity">Select City</label>
                        <select id="bcity" value={city} onChange={(e) => handleCityChange(e.target.value)} required>
                            <option value="">Select a city</option>
                            {cities.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="row">
                        <div className={`f${errors.clinicId ? " bad" : ""}`}>
                            <label htmlFor="bc">{t("lbl_clinic")}</label>
                            <select
                                id="bc"
                                value={clinicId}
                                aria-invalid={errors.clinicId ? "true" : "false"}
                                onChange={(e) => handleClinicChange(e.target.value)}
                            >
                                {!city ? (
                                    <option value="">Select a city first</option>
                                ) : (
                                    <>
                                        <option value="">{t("opt_select_clinic")}</option>
                                        {cityClinics.map((c) => (
                                            <option key={c.clinic_id} value={String(c.clinic_id)}>
                                                {c.clinic_name || c.name} ({c.district})
                                            </option>
                                        ))}
                                    </>
                                )}
                            </select>
                            <div className="err">{t("err_clinic")}</div>
                        </div>

                        <div className={`f${errors.doctorId ? " bad" : ""}`}>
                            <label htmlFor="bd">{t("lbl_doctor")}</label>
                            <select
                                id="bd"
                                value={doctorId}
                                aria-invalid={errors.doctorId ? "true" : "false"}
                                onChange={(e) => handleDoctorChange(e.target.value)}
                            >
                                {!clinicId ? (
                                    <option value="">{t("opt_select_clinic_first")}</option>
                                ) : loadingDoctors ? (
                                    <option value="">Loading doctors...</option>
                                ) : doctorsError ? (
                                    <option value="">Could not load doctors</option>
                                ) : !doctors.length ? (
                                    <option value="">No doctors available</option>
                                ) : (
                                    <>
                                        <option value="">{t("opt_select_doctor")}</option>
                                        {doctors.map((d) => (
                                            <option key={d.doctor_id} value={String(d.doctor_id)}>
                                                {d.name || d.doctor_name} ({d.specialization})
                                            </option>
                                        ))}
                                    </>
                                )}
                            </select>
                            <div className="err">{t("err_doctor")}</div>
                        </div>
                    </div>

                    <div className="row">
                        <div className={`f${errors.dateVal ? " bad" : ""}`}>
                            <label htmlFor="bdt">{t("lbl_date")}</label>
                            <input
                                type="date"
                                id="bdt"
                                min={today}
                                value={dateVal}
                                aria-invalid={errors.dateVal ? "true" : "false"}
                                onChange={(e) => handleDateChange(e.target.value)}
                            />
                            <div className="err">{t("err_date")}</div>
                        </div>

                        <div className={`f${errors.slotId ? " bad" : ""}`}>
                            <label htmlFor="bs">{t("lbl_slot")}</label>
                            <select
                                id="bs"
                                value={slotId}
                                aria-invalid={errors.slotId ? "true" : "false"}
                                onChange={(e) => {
                                    setSlotId(e.target.value);
                                    setErrors((prev) => ({ ...prev, slotId: !V.req(e.target.value) }));
                                }}
                            >
                                {!doctorId || !dateVal || !V.dateNotPast(dateVal) ? (
                                    <option value="">{t("opt_select_date_first")}</option>
                                ) : loadingSlots ? (
                                    <option value="">Loading slots...</option>
                                ) : slotsError ? (
                                    <option value="">Could not load slots</option>
                                ) : !slots.length ? (
                                    <option value="">{t("opt_no_free_slots")}</option>
                                ) : (
                                    <>
                                        <option value="">{t("opt_select_slot")}</option>
                                        {slots.map((sl) => (
                                            <option key={sl.slot_id} value={String(sl.slot_id)}>
                                                {formatSlotTime(sl.start_time, sl.end_time)}
                                            </option>
                                        ))}
                                    </>
                                )}
                            </select>
                            <div className="err">{t("err_slot")}</div>
                        </div>
                    </div>

                    <div className="row">
                        <div className={`f${errors.patientName ? " bad" : ""}`}>
                            <label htmlFor="bn">{t("lbl_patient_name")}</label>
                            <input
                                id="bn"
                                type="text"
                                autoComplete="name"
                                value={patientName}
                                aria-invalid={errors.patientName ? "true" : "false"}
                                onChange={(e) => setPatientName(e.target.value)}
                                onBlur={() => setErrors((prev) => ({ ...prev, patientName: !V.name(patientName) }))}
                            />
                            <div className="err">{t("err_name")}</div>
                        </div>

                        <div className={`f${errors.mobileNumber ? " bad" : ""}`}>
                            <label htmlFor="bp">{t("lbl_mobile")}</label>
                            <input
                                id="bp"
                                type="tel"
                                inputMode="numeric"
                                maxLength={10}
                                value={mobileNumber}
                                aria-invalid={errors.mobileNumber ? "true" : "false"}
                                onChange={(e) => setMobileNumber(sanitizePhoneInput(e.target.value))}
                                onBlur={() => setErrors((prev) => ({ ...prev, mobileNumber: !V.phone(mobileNumber) }))}
                            />
                            <div className="err">{t("err_phone")}</div>
                        </div>
                    </div>

                    <div className={`f${errors.reason ? " bad" : ""}`}>
                        <label htmlFor="br">{t("lbl_reason")}</label>
                        <textarea
                            id="br"
                            rows={3}
                            maxLength={200}
                            value={reason}
                            aria-invalid={errors.reason ? "true" : "false"}
                            onChange={(e) => setReason(e.target.value)}
                            onBlur={() => setErrors((prev) => ({ ...prev, reason: !V.reason(reason) }))}
                        />
                        <div className="hint">{t("hint_reason")}</div>
                        <div className="err">{t("err_reason")}</div>
                    </div>

                    <button className="btn" type="submit" disabled={submitting}>
                        {t("btn_request_appt")}
                    </button>
                </form>

                <aside className="stack">
                    <div className="card">
                        <h3>How appointment booking works</h3>
                        <ul className="info-list">
                            <li>Choose a clinic, available doctor, today or a future date, and an open time slot.</li>
                            <li>
                                Every new request is saved as <strong>Pending</strong> and reserves that slot.
                            </li>
                            <li>
                                Clinic staff approve or reject the request; you can track status in{" "}
                                <strong>My appointments</strong>.
                            </li>
                        </ul>
                    </div>

                    <div className="card">
                        <h3>Need urgent help?</h3>
                        <p>For medical emergencies, do not wait for an appointment slot. Call immediately:</p>
                        <p>
                            <strong>Ambulance:</strong> 108 &bull; <strong>Emergency:</strong> 112 &bull;{" "}
                            <strong>Health Helpline:</strong> 104
                        </p>
                        <div className="card-actions">
                            <Link className="btn ghost sm" to="/health">
                                {t("nav_health")}
                            </Link>
                            <Link className="btn ghost sm" to="/clinics">
                                {t("nav_clinics")}
                            </Link>
                        </div>
                    </div>
                </aside>
            </div>
        </>
    );
}
