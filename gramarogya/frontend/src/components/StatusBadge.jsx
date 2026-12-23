import { useLanguage } from "../context/LanguageContext";

export default function StatusBadge({ status, translate = true }) {
    const { translateStatus } = useLanguage();
    const cls = String(status || "").toLowerCase();
    const label = translate ? translateStatus(status) : status;
    return <span className={`st ${cls}`}>{label}</span>;
}
