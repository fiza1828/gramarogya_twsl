const TOKEN_KEY = "gram_arogya_token";
const API_BASE = import.meta.env?.VITE_API_URL || "";

export function getToken() {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
    if (typeof localStorage === "undefined") return;
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
}

export function logoutStorage() {
    setToken(null);
}

export async function apiFetch(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers
    });

    let data = null;
    try {
        data = await res.json();
    } catch {
        data = null;
    }

    if (!res.ok) {
        const err = new Error(data?.error || `Request failed (${res.status})`);
        err.status = res.status;
        throw err;
    }
    return data;
}

export function todayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function formatSlotTime(startTime, endTime) {
    const st = String(startTime || "").slice(0, 5);
    const et = String(endTime || "").slice(0, 5);
    return `${st} - ${et}`;
}
