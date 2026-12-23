import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../lib/api";
import { useLanguage } from "../context/LanguageContext";

const FALLBACK_TOPICS = [
    {
        info_id: 1,
        title: "Vaccination schedule",
        category: "Immunisation",
        content: "Keep the immunisation card safe and visit your nearest health centre on the due date for BCG, OPV, DPT, and Measles vaccines."
    },
    {
        info_id: 2,
        title: "Maternal care & nutrition",
        category: "Women & Maternity",
        content: "Attend regular antenatal check-ups during pregnancy, take iron and folic acid tablets as advised, and seek immediate care for severe headache or bleeding."
    },
    {
        info_id: 3,
        title: "First aid for wounds and burns",
        category: "First Aid",
        content: "Clean minor cuts with clean running water, apply clean dressing, and visit a clinic immediately if bleeding does not stop or a burn is deep."
    },
    {
        info_id: 4,
        title: "Child diarrhoea & ORS preparation",
        category: "Child Care",
        content: "Mix one packet of ORS in one litre of clean drinking water. Give small sips frequently and continue breastfeeding or soft food."
    },
    {
        info_id: 5,
        title: "Preventing malaria and dengue",
        category: "Disease Prevention",
        content: "Empty stagnant water near homes every week, sleep under insecticide-treated bed nets, and get a blood test early if fever lasts over two days."
    },
    {
        info_id: 6,
        title: "Blood pressure & diabetes screening",
        category: "Chronic Care",
        content: "Adults over 30 should check blood pressure and fasting blood sugar every six months at the primary health centre, even without symptoms."
    }
];

export default function HealthPage() {
    const { t } = useLanguage();
    const [topics, setTopics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState("");

    useEffect(() => {
        document.title = "Health Information - Gram Arogya";
        let active = true;
        async function loadTopics() {
            try {
                const data = await apiFetch("/api/health");
                if (!active) return;
                setTopics(Array.isArray(data) && data.length ? data : FALLBACK_TOPICS);
            } catch {
                if (!active) return;
                setTopics(FALLBACK_TOPICS);
            } finally {
                if (active) setLoading(false);
            }
        }
        loadTopics();
        return () => {
            active = false;
        };
    }, []);

    const categories = useMemo(
        () => [...new Set(topics.map((x) => x.category).filter(Boolean))].sort(),
        [topics]
    );

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return topics.filter((x) => {
            const matchQ = !q || `${x.title} ${x.category} ${x.content}`.toLowerCase().includes(q);
            const matchC = !category || x.category === category;
            return matchQ && matchC;
        });
    }, [topics, query, category]);

    return (
        <>
            <h1>{t("health_title")}</h1>
            <p className="lead">{t("health_lead")}</p>

            <div className="filter-box">
                <div className="filters" style={{ gridTemplateColumns: "2fr 1fr auto", marginBottom: 0 }}>
                    <input
                        id="hq"
                        type="search"
                        placeholder="Search health topics"
                        aria-label="Search health topics"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    <select
                        id="hc"
                        aria-label="Category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                    >
                        <option value="">{t("health_all_categories")}</option>
                        {categories.map((c) => (
                            <option key={c} value={c}>
                                {c}
                            </option>
                        ))}
                    </select>
                    <button
                        className="btn ghost"
                        type="button"
                        onClick={() => {
                            setQuery("");
                            setCategory("");
                        }}
                    >
                        {t("btn_clear")}
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="empty">Loading health topics...</div>
            ) : !filtered.length ? (
                <div className="empty">No health topic matches your filter.</div>
            ) : (
                <div className="grid-3">
                    {filtered.map((x) => (
                        <article key={x.info_id} className="card">
                            <h3>{x.title}</h3>
                            <p>{x.content}</p>
                            <span className="tag">{x.category}</span>
                        </article>
                    ))}
                </div>
            )}

            <section style={{ marginTop: "30px" }}>
                <h2>{t("health_emergency")}</h2>
                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>{t("em_service")}</th>
                                <th>{t("em_number")}</th>
                                <th>Availability</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td>{t("em_ambulance")}</td>
                                <td>
                                    <a className="emergency-num" href="tel:108">
                                        108
                                    </a>
                                </td>
                                <td>24x7 Free Emergency Medical Response</td>
                            </tr>
                            <tr>
                                <td>{t("em_national")}</td>
                                <td>
                                    <a className="emergency-num" href="tel:112">
                                        112
                                    </a>
                                </td>
                                <td>24x7 Police, Fire &amp; Medical Emergency</td>
                            </tr>
                            <tr>
                                <td>{t("em_helpline")}</td>
                                <td>
                                    <a className="emergency-num" href="tel:104">
                                        104
                                    </a>
                                </td>
                                <td>24x7 Doctor Advice &amp; Health Support</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>
        </>
    );
}
