import { todayISO } from "./api.js";

export const V = {
    name: (v) => /^[A-Za-z][A-Za-z .]{2,}$/.test(String(v || "").trim()),
    phone: (v) => /^[6-9]\d{9}$/.test(String(v || "").trim()),
    email: (v) => /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(String(v || "").trim()),
    req: (v) => String(v ?? "").trim() !== "",
    pw: (v) => {
        const s = String(v || "");
        return s.length >= 8 && /[A-Z]/.test(s) && /[a-z]/.test(s) && /\d/.test(s);
    },
    reason: (v) => {
        const len = String(v || "").trim().length;
        return len >= 10 && len <= 200;
    },
    dateNotPast: (v) => {
        if (!v) return false;
        return String(v) >= todayISO();
    },
    nonNegInt: (v) => {
        if (v === "" || v === null || v === undefined) return false;
        const n = Number(v);
        return Number.isInteger(n) && n >= 0 && n <= 70;
    }
};

export function sanitizePhoneInput(value) {
    return String(value || "").replace(/\D/g, "").slice(0, 10);
}
