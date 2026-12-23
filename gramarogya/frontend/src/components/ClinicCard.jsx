import { Link } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext";

export default function ClinicCard({ clinic, showCommaBeforeDistrict = true }) {
    const { t } = useLanguage();
    const name = clinic.name || clinic.clinic_name;
    const phone = clinic.phone || clinic.contact_number;
    const services = clinic.serviceNames || clinic.services || [];

    return (
        <article className="card">
            <h3>{name}</h3>
            <p>
                {showCommaBeforeDistrict
                    ? `${clinic.address}, ${clinic.district}`
                    : `${clinic.address} (${clinic.district})`}
            </p>
            <p>Timings: {clinic.timings}</p>
            <p>Phone: {phone}</p>
            <div>
                {services.map((svc) => (
                    <span key={svc} className="tag">
                        {svc}
                    </span>
                ))}
            </div>
            <div className="card-actions">
                <Link className="btn ghost sm" to={`/clinics/${clinic.clinic_id}`}>
                    {t("btn_details", "View details")}
                </Link>
                <Link className="btn sm" to={`/book?clinic=${clinic.clinic_id}`}>
                    {t("btn_book_here", "Book here")}
                </Link>
            </div>
        </article>
    );
}
