import { createContext, useCallback, useContext, useEffect, useState } from "react";
import translations from "../locales/translations.json";
import { apiFetch, getToken } from "../lib/api";

const STORAGE_KEY = "gram_arogya_lang";

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
    const [lang, setLangState] = useState(() => {
        if (typeof localStorage === "undefined") return "en";
        const saved = localStorage.getItem(STORAGE_KEY);
        return saved && translations[saved] ? saved : "en";
    });

    useEffect(() => {
        document.documentElement.lang = lang;
    }, [lang]);

    const t = useCallback(
        (key, fallback = "") => {
            const pack = translations[lang] || translations.en || {};
            return pack[key] ?? translations.en?.[key] ?? fallback ?? key;
        },
        [lang]
    );

    const translateStatus = useCallback(
        (status) => {
            const s = String(status || "").toLowerCase();
            const map = {
                pending: "status_pending",
                approved: "status_approved",
                rejected: "status_rejected",
                cancelled: "status_cancelled",
                free: "status_free",
                booked: "status_booked"
            };
            return map[s] ? t(map[s], status) : status;
        },
        [t]
    );

    const setLanguage = useCallback(async (localeCode, syncDb = true) => {
        const nextLang = translations[localeCode] ? localeCode : "en";
        setLangState(nextLang);
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(STORAGE_KEY, nextLang);
        }

        if (syncDb && getToken()) {
            try {
                await apiFetch("/api/auth/profile", {
                    method: "PATCH",
                    body: JSON.stringify({ locale_code: nextLang })
                });
            } catch {
                // Ignore background locale sync failure
            }
        }
    }, []);

    return (
        <LanguageContext.Provider value={{ lang, t, translateStatus, setLanguage }}>
            {children}
        </LanguageContext.Provider>
    );
}

export function useLanguage() {
    const ctx = useContext(LanguageContext);
    if (!ctx) {
        throw new Error("useLanguage must be used within LanguageProvider");
    }
    return ctx;
}
