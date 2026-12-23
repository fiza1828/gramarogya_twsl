import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { useLanguage } from "../context/LanguageContext";
import ClinicCard from "../components/ClinicCard";
import StatusMessage from "../components/StatusMessage";

export default function HomePage() {
    const { t } = useLanguage();
    const [searchParams] = useSearchParams();
    const denied = searchParams.get("denied") === "1";

    const [clinics, setClinics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        document.title = "Gram Arogya - Rural Healthcare Appointment System";
        let active = true;
        async function loadFeatured() {
            try {
                const data = await apiFetch("/api/clinics");
                if (!active) return;
                setClinics((data || []).slice(0, 3));
                setError("");
            } catch (err) {
                if (!active) return;
                setError(err.message);
            } finally {
                if (active) setLoading(false);
            }
        }
        loadFeatured();
        return () => {
            active = false;
        };
    }, []);

    return (
        <>
            {denied && <StatusMessage message="Access denied for your account role." kind="bad" />}

            <section className="hero">
                <h1>{t("home_hero_title")}</h1>
                <p className="lead">{t("home_hero_lead")}</p>
                <div className="card-actions">
                    <Link className="btn" to="/clinics">
                        {t("home_btn_find")}
                    </Link>
                    <Link className="btn ghost" to="/book">
                        {t("home_btn_book")}
                    </Link>
                    <Link className="btn ghost" to="/health">
                        {t("home_btn_health")}
                    </Link>
                </div>
            </section>

            <section className="grid-3" aria-label="System highlights">
                <div className="card">
                    <h3>{t("home_card1_title")}</h3>
                    <p>{t("home_card1_desc")}</p>
                </div>
                <div className="card">
                    <h3>{t("home_card2_title")}</h3>
                    <p>{t("home_card2_desc")}</p>
                </div>
                <div className="card">
                    <h3>{t("home_card3_title")}</h3>
                    <p>{t("home_card3_desc")}</p>
                </div>
            </section>

            <section style={{ marginTop: "28px" }}>
                <div className="section-head">
                    <h2>{t("home_quick_clinics")}</h2>
                    <Link className="btn ghost sm" to="/clinics">
                        {t("home_view_all_clinics")}
                    </Link>
                </div>

                {loading ? (
                    <div className="empty">Loading clinics...</div>
                ) : error ? (
                    <div className="empty">Unable to load clinics from the server ({error}).</div>
                ) : !clinics.length ? (
                    <div className="empty">{t("clinics_empty")}</div>
                ) : (
                    <div className="grid-3">
                        {clinics.map((c) => (
                            <ClinicCard key={c.clinic_id} clinic={c} showCommaBeforeDistrict={false} />
                        ))}
                    </div>
                )}
            </section>
        </>
    );
}
