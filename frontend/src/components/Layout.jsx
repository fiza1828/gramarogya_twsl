import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";

export default function Layout() {
    const { user, role, isLoggedIn, unreadCount, logout } = useAuth();
    const { lang, t, setLanguage } = useLanguage();
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    const navClass = ({ isActive }) => (isActive ? "on" : undefined);

    return (
        <>
            <header id="site-header">
                <a className="skip-link" href="#main-content">
                    Skip to main content
                </a>
                <div className="bar">
                    <Link className="brand" to="/">
                        {t("brand", "Gram Arogya")}
                    </Link>

                    <nav aria-label="Main navigation">
                        <NavLink to="/" end className={navClass}>
                            {t("nav_home", "Home")}
                        </NavLink>
                        <NavLink to="/clinics" className={navClass}>
                            {t("nav_clinics", "Find clinics")}
                        </NavLink>
                        <NavLink to="/book" className={navClass}>
                            {t("nav_book", "Book appointment")}
                        </NavLink>
                        {isLoggedIn && (
                            <NavLink to="/appointments" className={navClass}>
                                <span>{t("nav_appointments", "My appointments")}</span>
                                {unreadCount > 0 && (
                                    <span className="badge-count" aria-label="Unread notifications">
                                        {unreadCount}
                                    </span>
                                )}
                            </NavLink>
                        )}
                        {(role === "Clinic Staff" || role === "Admin") && (
                            <NavLink to="/staff" className={navClass}>
                                {t("nav_staff", "Staff dashboard")}
                            </NavLink>
                        )}
                        {role === "Admin" && (
                            <NavLink to="/admin" className={navClass}>
                                {t("nav_admin", "Admin dashboard")}
                            </NavLink>
                        )}
                        <NavLink to="/health" className={navClass}>
                            {t("nav_health", "Health info")}
                        </NavLink>
                    </nav>

                    <div className="header-controls">
                        {isLoggedIn ? (
                            <>
                                <span className="user-pill">
                                    {user?.name || user?.email} ({role || "Patient"})
                                </span>
                                <button type="button" className="btn ghost sm" onClick={handleLogout}>
                                    {t("nav_logout", "Logout")}
                                </button>
                            </>
                        ) : (
                            <NavLink
                                to="/login"
                                className={({ isActive }) => `btn ghost sm${isActive ? " on" : ""}`}
                            >
                                {t("nav_login", "Login")}
                            </NavLink>
                        )}

                        <select
                            className="lang"
                            id="lang"
                            aria-label="Language"
                            value={lang}
                            onChange={(e) => setLanguage(e.target.value, true)}
                        >
                            <option value="en">English</option>
                            <option value="kn">ಕನ್ನಡ</option>
                            <option value="hi">हिन्दी</option>
                        </select>
                    </div>
                </div>
            </header>

            <main id="main-content">
                <Outlet />
            </main>

            <footer id="site-footer">
                <span>{t("footer_text")}</span>
            </footer>
        </>
    );
}
