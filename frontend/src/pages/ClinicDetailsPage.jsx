import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { apiFetch, formatSlotTime } from "../lib/api";
import { useLanguage } from "../context/LanguageContext";
import StatusBadge from "../components/StatusBadge";

export default function ClinicDetailsPage() {
    const { id: paramId } = useParams();
    const [searchParams] = useSearchParams();
    const clinicId = Number(paramId || searchParams.get("id"));
    const { t } = useLanguage();

    const [clinic, setClinic] = useState(null);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);

    useEffect(() => {
        document.title = "Clinic Details - Gram Arogya";
        if (!clinicId || !Number.isInteger(clinicId) || clinicId <= 0) {
            setLoading(false);
            setNotFound(true);
            return;
        }
        let active = true;
        async function loadDetails() {
            setLoading(true);
            try {
                const data = await apiFetch(`/api/clinics/${clinicId}`);
                if (!active) return;
                setClinic(data);
                setNotFound(false);
            } catch {
                if (!active) return;
                setClinic(null);
                setNotFound(true);
            } finally {
                if (active) setLoading(false);
            }
        }
        loadDetails();
        return () => {
            active = false;
        };
    }, [clinicId]);

    if (!clinicId) {
        return (
            <>
                <div className="section-head">
                    <h1>{t("details_title")}</h1>
                    <Link className="btn ghost sm" to="/clinics">
                        {t("details_back")}
                    </Link>
                </div>
                <div className="card">
                    <p>
                        No clinic selected. <Link to="/clinics">Browse clinics</Link>.
                    </p>
                </div>
            </>
        );
    }

    if (loading) {
        return (
            <>
                <div className="section-head">
                    <h1>{t("details_title")}</h1>
                    <Link className="btn ghost sm" to="/clinics">
                        {t("details_back")}
                    </Link>
                </div>
                <div className="card">
                    <p>Loading clinic information...</p>
                </div>
            </>
        );
    }

    if (notFound || !clinic) {
        return (
            <>
                <div className="section-head">
                    <h1>{t("details_title")}</h1>
                    <Link className="btn ghost sm" to="/clinics">
                        {t("details_back")}
                    </Link>
                </div>
                <div className="card">
                    <p>
                        Clinic not found. <Link to="/clinics">Return to clinic list</Link>.
                    </p>
                </div>
            </>
        );
    }

    const clinicName = clinic.name || clinic.clinic_name;
    const services = clinic.serviceNames || [];
    const doctors = clinic.doctors || [];
    const slots = clinic.slots || [];
    const docMap = Object.fromEntries(doctors.map((d) => [d.doctor_id, d.name || d.doctor_name]));

    return (
        <>
            <div className="section-head">
                <h1>{clinicName}</h1>
                <Link className="btn ghost sm" to="/clinics">
                    {t("details_back")}
                </Link>
            </div>

            <div className="card" style={{ marginBottom: "18px" }}>
                <p>
                    <strong>Address:</strong> {clinic.address}
                </p>
                <p>
                    <strong>District:</strong> {clinic.district}
                </p>
                <p>
                    <strong>Timings:</strong> {clinic.timings}
                </p>
                <p>
                    <strong>Phone:</strong> {clinic.phone || clinic.contact_number}
                </p>
                <p>
                    <strong>Status:</strong>{" "}
                    <StatusBadge status={clinic.status} translate={false} />
                </p>
                <div className="card-actions">
                    <Link className="btn" to={`/book?clinic=${clinic.clinic_id}`}>
                        {t("btn_book_here", "Book here")}
                    </Link>
                </div>
            </div>

            <section style={{ marginBottom: "22px" }}>
                <h2>{t("details_services")}</h2>
                {services.length ? (
                    <div className="grid">
                        {services.map((name) => (
                            <div key={name} className="card">
                                <h3>{name}</h3>
                                <p>Available at {clinicName}</p>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="empty">No services listed.</div>
                )}
            </section>

            <section style={{ marginBottom: "22px" }}>
                <h2>{t("details_doctors")}</h2>
                {doctors.length ? (
                    <div className="grid">
                        {doctors.map((d) => (
                            <div key={d.doctor_id} className="card">
                                <h3>{d.name || d.doctor_name}</h3>
                                <p>Specialization: {d.specialization}</p>
                                <p>Experience: {d.experience} years</p>
                                <div className="card-actions">
                                    <Link
                                        className="btn sm"
                                        to={`/book?clinic=${clinic.clinic_id}&doctor=${d.doctor_id}`}
                                    >
                                        {t("btn_book_here", "Book here")}
                                    </Link>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="empty">No doctors assigned yet.</div>
                )}
            </section>

            <section>
                <h2>{t("details_slots")}</h2>
                {!doctors.length || !slots.length ? (
                    <div className="empty">{t("details_no_slots")}</div>
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Doctor</th>
                                    <th>Date</th>
                                    <th>Time</th>
                                    <th>Status</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {slots.map((sl) => (
                                    <tr key={sl.slot_id}>
                                        <td>{sl.doctor_name || docMap[sl.doctor_id] || ""}</td>
                                        <td>{sl.appointment_date}</td>
                                        <td>{formatSlotTime(sl.start_time, sl.end_time)}</td>
                                        <td>
                                            <StatusBadge status="Free" />
                                        </td>
                                        <td>
                                            <Link
                                                className="btn sm"
                                                to={`/book?clinic=${clinic.clinic_id}&doctor=${sl.doctor_id}&date=${sl.appointment_date}&slot=${sl.slot_id}`}
                                            >
                                                {t("btn_book_here", "Book here")}
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </>
    );
}
