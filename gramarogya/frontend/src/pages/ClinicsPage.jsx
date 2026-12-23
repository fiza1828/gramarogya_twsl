import { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import {
    buildDropdownSuggestions,
    clinicMatchesQuery,
    computeFilteredOptions,
    extractUniqueServices
} from "../lib/clinicFilters";
import { useLanguage } from "../context/LanguageContext";
import ClinicCard from "../components/ClinicCard";

function LocationIcon() {
    return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
        </svg>
    );
}

function ServiceIcon() {
    return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
    );
}

function ClinicIcon() {
    return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 21h18" />
            <path d="M5 21V7l8-4v18" />
            <path d="M19 21V11l-6-4" />
            <path d="M9 9h1" />
            <path d="M9 13h1" />
            <path d="M9 17h1" />
        </svg>
    );
}

export default function ClinicsPage() {
    const { t } = useLanguage();
    const searchFieldRef = useRef(null);

    const [allClinics, setAllClinics] = useState([]);
    const [allServices, setAllServices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    const [query, setQuery] = useState("");
    const [district, setDistrict] = useState("");
    const [clinicId, setClinicId] = useState("");
    const [service, setService] = useState("");
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);

    useEffect(() => {
        document.title = "Find Clinics - Gram Arogya";
        let active = true;
        async function loadClinics() {
            try {
                const clinics = await apiFetch("/api/clinics");
                if (!active) return;
                const normalized = (clinics || []).map((c) => ({
                    ...c,
                    name: c.name || c.clinic_name,
                    phone: c.phone || c.contact_number,
                    serviceNames: Array.isArray(c.serviceNames)
                        ? c.serviceNames
                        : String(c.available_services || "")
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean)
                }));
                setAllClinics(normalized);
                const uniqueSvcs = extractUniqueServices(normalized, []);
                setAllServices(uniqueSvcs.map((name, idx) => ({ service_id: idx + 1, name })));
                setLoadError("");
            } catch (err) {
                if (!active) return;
                setAllClinics([]);
                setAllServices([]);
                setLoadError(err.message);
            } finally {
                if (active) setLoading(false);
            }
        }
        loadClinics();
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        const handleDocClick = (e) => {
            if (searchFieldRef.current && !searchFieldRef.current.contains(e.target)) {
                setDropdownOpen(false);
                setActiveIndex(-1);
            }
        };
        document.addEventListener("click", handleDocClick);
        return () => document.removeEventListener("click", handleDocClick);
    }, []);

    const districts = useMemo(
        () => [...new Set(allClinics.map((c) => c.district).filter(Boolean))].sort(),
        [allClinics]
    );

    const filterState = useMemo(
        () => computeFilteredOptions(allClinics, allServices, { query, district, clinicId, service }),
        [allClinics, allServices, query, district, clinicId, service]
    );

    const rawQ = query.trim();
    const suggestions = useMemo(
        () => buildDropdownSuggestions(allClinics, allServices, rawQ),
        [allClinics, allServices, rawQ]
    );

    const flatSuggestions = useMemo(() => {
        const items = [];
        suggestions.locations.forEach((loc) => items.push({ type: "location", value: loc, id: "" }));
        suggestions.services.forEach((svc) => items.push({ type: "service", value: svc, id: "" }));
        suggestions.clinics.forEach((c) => items.push({ type: "clinic", value: c.name, id: String(c.clinic_id) }));
        return items;
    }, [suggestions]);

    const applySuggestion = (item) => {
        setQuery(item.value);
        setDropdownOpen(false);
        setActiveIndex(-1);

        if (item.type === "location") {
            setClinicId("");
            if (district && !allClinics.some((c) => c.district === district && clinicMatchesQuery(c, item.value))) {
                setDistrict("");
            }
        } else if (item.type === "service") {
            setClinicId("");
            setService(item.value);
        } else if (item.type === "clinic") {
            const picked = allClinics.find((c) => String(c.clinic_id) === String(item.id));
            if (picked) {
                if (district && picked.district !== district) setDistrict("");
                if (service && !(picked.serviceNames || []).includes(service)) setService("");
            }
            setClinicId(String(item.id));
        }
    };

    const handleSearchKeyDown = (e) => {
        if (e.key === "Escape") {
            setDropdownOpen(false);
            setActiveIndex(-1);
            return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!dropdownOpen) {
                setDropdownOpen(true);
            }
            if (!flatSuggestions.length) {
                setActiveIndex(-1);
                return;
            }
            const delta = e.key === "ArrowDown" ? 1 : -1;
            setActiveIndex((prev) =>
                prev < 0 ? (delta > 0 ? 0 : flatSuggestions.length - 1) : (prev + delta + flatSuggestions.length) % flatSuggestions.length
            );
            return;
        }
        if (e.key === "Enter" && dropdownOpen && activeIndex >= 0 && flatSuggestions[activeIndex]) {
            e.preventDefault();
            applySuggestion(flatSuggestions[activeIndex]);
        }
    };

    const handleReset = () => {
        setQuery("");
        setClinicId("");
        setDistrict("");
        setService("");
        setDropdownOpen(false);
        setActiveIndex(-1);
    };

    const defaultClinicLabel = rawQ
        ? `${t("clinics_all_clinics", "All clinics")} (${filterState.baseClinics.length})`
        : t("clinics_all_clinics", "All clinics");

    let statusText = "";
    if (loadError) {
        statusText = "Could not load clinics from backend API.";
    } else if (!loading) {
        statusText = rawQ
            ? `${filterState.results.length} clinic${filterState.results.length === 1 ? "" : "s"} shown (${filterState.baseClinics.length} matching "${rawQ}"). Choose a clinic or service from the dropdowns above.`
            : `Showing ${filterState.results.length} active clinic${filterState.results.length === 1 ? "" : "s"}.`;
    }

    let runningIdx = 0;

    return (
        <>
            <h1>{t("clinics_title")}</h1>
            <p className="lead">{t("clinics_lead")}</p>

            <form
                className="filter-box filter-rows"
                noValidate
                autoComplete="off"
                onSubmit={(e) => {
                    e.preventDefault();
                    setDropdownOpen(false);
                }}
            >
                <div className="filter-row-top">
                    <div
                        ref={searchFieldRef}
                        className="filter-field filter-search-field"
                        onBlur={(e) => {
                            if (!searchFieldRef.current?.contains(e.relatedTarget)) {
                                setDropdownOpen(false);
                                setActiveIndex(-1);
                            }
                        }}
                    >
                        <label htmlFor="q">City, village or clinic</label>
                        <div className="search-input-wrap">
                            <span className="search-input-icon" aria-hidden="true">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="11" cy="11" r="8" />
                                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                </svg>
                            </span>
                            <input
                                id="q"
                                type="search"
                                value={query}
                                placeholder={t("clinics_search_ph")}
                                aria-label="Search clinics"
                                aria-autocomplete="list"
                                aria-controls="clinic-suggestions"
                                aria-expanded={dropdownOpen}
                                aria-activedescendant={activeIndex >= 0 ? `clinic-suggest-opt-${activeIndex}` : undefined}
                                onChange={(e) => {
                                    setQuery(e.target.value);
                                    setDropdownOpen(true);
                                    setActiveIndex(-1);
                                }}
                                onFocus={() => setDropdownOpen(true)}
                                onClick={() => setDropdownOpen(true)}
                                onKeyDown={handleSearchKeyDown}
                            />
                        </div>

                        {dropdownOpen && (
                            <div id="clinic-suggestions" className="search-dropdown" role="listbox" aria-label="Search suggestions">
                                {!flatSuggestions.length ? (
                                    <div className="search-dropdown-empty">{t("clinics_suggest_empty")}</div>
                                ) : (
                                    <>
                                        {suggestions.locations.length > 0 && (
                                            <div className="search-dropdown-group">
                                                <div className="search-dropdown-head">
                                                    <LocationIcon />
                                                    <span>{t("clinics_suggest_locations")}</span>
                                                </div>
                                                {suggestions.locations.map((loc) => {
                                                    const idx = runningIdx++;
                                                    const isActive = idx === activeIndex;
                                                    return (
                                                        <button
                                                            key={`loc-${loc}`}
                                                            type="button"
                                                            id={`clinic-suggest-opt-${idx}`}
                                                            className={`search-dropdown-item${isActive ? " is-active" : ""}`}
                                                            role="option"
                                                            aria-selected={isActive}
                                                            onClick={() => applySuggestion({ type: "location", value: loc, id: "" })}
                                                        >
                                                            <span className="search-dropdown-item-icon">
                                                                <LocationIcon />
                                                            </span>
                                                            <span className="search-dropdown-item-body">
                                                                <span className="search-dropdown-title">{loc}</span>
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {suggestions.services.length > 0 && (
                                            <div className="search-dropdown-group">
                                                <div className="search-dropdown-head">
                                                    <ServiceIcon />
                                                    <span>{t("clinics_suggest_services")}</span>
                                                </div>
                                                {suggestions.services.map((svc) => {
                                                    const idx = runningIdx++;
                                                    const isActive = idx === activeIndex;
                                                    return (
                                                        <button
                                                            key={`svc-${svc}`}
                                                            type="button"
                                                            id={`clinic-suggest-opt-${idx}`}
                                                            className={`search-dropdown-item${isActive ? " is-active" : ""}`}
                                                            role="option"
                                                            aria-selected={isActive}
                                                            onClick={() => applySuggestion({ type: "service", value: svc, id: "" })}
                                                        >
                                                            <span className="search-dropdown-item-icon">
                                                                <ServiceIcon />
                                                            </span>
                                                            <span className="search-dropdown-item-body">
                                                                <span className="search-dropdown-title">{svc}</span>
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {suggestions.clinics.length > 0 && (
                                            <div className="search-dropdown-group">
                                                <div className="search-dropdown-head">
                                                    <ClinicIcon />
                                                    <span>{t("clinics_suggest_clinics")}</span>
                                                </div>
                                                {suggestions.clinics.map((c) => {
                                                    const idx = runningIdx++;
                                                    const isActive = idx === activeIndex;
                                                    return (
                                                        <button
                                                            key={`cl-${c.clinic_id}`}
                                                            type="button"
                                                            id={`clinic-suggest-opt-${idx}`}
                                                            className={`search-dropdown-item${isActive ? " is-active" : ""}`}
                                                            role="option"
                                                            aria-selected={isActive}
                                                            onClick={() =>
                                                                applySuggestion({
                                                                    type: "clinic",
                                                                    value: c.name,
                                                                    id: String(c.clinic_id)
                                                                })
                                                            }
                                                        >
                                                            <span className="search-dropdown-item-icon">
                                                                <ClinicIcon />
                                                            </span>
                                                            <span className="search-dropdown-item-body">
                                                                <span className="search-dropdown-title">{c.name}</span>
                                                                <span className="search-dropdown-sub">
                                                                    {c.address}, {c.district} &bull; {(c.serviceNames || []).join(", ")}
                                                                </span>
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="filter-field">
                        <label htmlFor="fc">Clinic</label>
                        <select
                            id="fc"
                            aria-label="Clinic"
                            value={filterState.selectedClinicId}
                            onChange={(e) => {
                                setDropdownOpen(false);
                                setClinicId(e.target.value);
                            }}
                        >
                            <option value="">{defaultClinicLabel}</option>
                            {filterState.baseClinics.map((c) => (
                                <option key={c.clinic_id} value={String(c.clinic_id)}>
                                    {c.name} — {c.address}
                                </option>
                            ))}
                        </select>
                    </div>

                    <button className="btn" type="submit">
                        {t("btn_search")}
                    </button>
                    <button className="btn ghost" type="button" onClick={handleReset}>
                        {t("btn_clear")}
                    </button>
                </div>

                <div className="filter-row-bottom">
                    <div className="filter-field">
                        <label htmlFor="fd">District</label>
                        <select
                            id="fd"
                            aria-label="District"
                            value={district}
                            onChange={(e) => setDistrict(e.target.value)}
                        >
                            <option value="">{t("clinics_all_districts")}</option>
                            {districts.map((d) => (
                                <option key={d} value={d}>
                                    {d}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="filter-field">
                        <label htmlFor="fs">Service</label>
                        <select
                            id="fs"
                            aria-label="Service"
                            value={filterState.selectedService}
                            onChange={(e) => setService(e.target.value)}
                        >
                            <option value="">{t("clinics_all_services")}</option>
                            {filterState.availableServices.map((svcName) => (
                                <option key={svcName} value={svcName}>
                                    {svcName}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            </form>

            <div className="filter-status" aria-live="polite">
                {statusText}
            </div>

            {loading ? (
                <div className="empty">Loading clinics...</div>
            ) : loadError ? (
                <div className="empty">
                    Unable to load clinics: {loadError}. Ensure the Node.js backend and MySQL are running.
                </div>
            ) : !filterState.results.length ? (
                <div className="empty">{t("clinics_empty")}</div>
            ) : (
                <div className="grid">
                    {filterState.results.map((c) => (
                        <ClinicCard key={c.clinic_id} clinic={c} showCommaBeforeDistrict />
                    ))}
                </div>
            )}
        </>
    );
}
