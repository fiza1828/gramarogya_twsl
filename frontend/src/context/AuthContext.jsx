import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, getToken, logoutStorage, setToken } from "../lib/api";
import { useLanguage } from "./LanguageContext";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const { setLanguage } = useLanguage();
    const [user, setUser] = useState(null);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);

    const refreshAuth = useCallback(async () => {
        const token = getToken();
        if (!token) {
            setUser(null);
            setUnreadCount(0);
            setLoading(false);
            return null;
        }
        try {
            const data = await apiFetch("/api/auth/me");
            setUser(data.user || null);
            setUnreadCount(data.unreadCount || 0);

            const dbLocale = data.user?.locale_code;
            if (dbLocale && !localStorage.getItem("gram_arogya_lang")) {
                await setLanguage(dbLocale, false);
            }
            return data.user || null;
        } catch {
            logoutStorage();
            setUser(null);
            setUnreadCount(0);
            return null;
        } finally {
            setLoading(false);
        }
    }, [setLanguage]);

    useEffect(() => {
        refreshAuth();
    }, [refreshAuth]);

    const login = useCallback(async (email, password) => {
        const data = await apiFetch("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password })
        });
        setToken(data.token);
        setUser(data.user);
        setLoading(false);
        try {
            const me = await apiFetch("/api/auth/me");
            setUser(me.user || data.user);
            setUnreadCount(me.unreadCount || 0);
        } catch {
            setUnreadCount(0);
        }
        return data;
    }, []);

    const register = useCallback(async (payload) => {
        const data = await apiFetch("/api/auth/register", {
            method: "POST",
            body: JSON.stringify(payload)
        });
        setToken(data.token);
        setUser(data.user);
        setUnreadCount(0);
        setLoading(false);
        return data;
    }, []);

    const logout = useCallback(() => {
        logoutStorage();
        setUser(null);
        setUnreadCount(0);
    }, []);

    const role = user?.role || null;
    const isLoggedIn = Boolean(user);

    return (
        <AuthContext.Provider
            value={{
                user,
                role,
                isLoggedIn,
                unreadCount,
                loading,
                login,
                register,
                logout,
                refreshAuth,
                setUser,
                setUnreadCount
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error("useAuth must be used within AuthProvider");
    }
    return ctx;
}
