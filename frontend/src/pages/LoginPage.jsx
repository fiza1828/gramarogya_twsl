import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { V, sanitizePhoneInput } from "../lib/validation";
import StatusMessage from "../components/StatusMessage";

export default function LoginPage() {
    const { isLoggedIn, role, login, register } = useAuth();
    const { lang, t } = useLanguage();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const formRef = useRef(null);

    const [isRegister, setIsRegister] = useState(searchParams.get("mode") === "register");
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [regRole, setRegRole] = useState("");
    const [address, setAddress] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPw, setConfirmPw] = useState("");
    const [errors, setErrors] = useState({});
    const [msg, setMsg] = useState({ text: "", kind: "ok" });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        document.title = "Login / Register - Gram Arogya";
    }, []);

    const getRedirectPath = (userRole) => {
        const next = searchParams.get("next");
        if (next && !next.includes("/login") && !next.includes("login.html")) {
            return next.startsWith("/") ? next : `/${next}`;
        }
        if (userRole === "Admin") return "/admin";
        if (userRole === "Clinic Staff") return "/staff";
        return "/appointments";
    };

    useEffect(() => {
        if (isLoggedIn && role) {
            navigate(getRedirectPath(role), { replace: true });
        }
    }, [isLoggedIn, role]);

    const switchMode = (reg) => {
        setIsRegister(reg);
        setErrors({});
        setMsg({ text: "", kind: "ok" });
    };

    const validateSingle = (field, value = null) => {
        let valid = true;
        if (field === "email") valid = V.email(value ?? email);
        else if (field === "password") {
            const v = value ?? password;
            valid = isRegister ? V.pw(v) : v.length > 0;
        } else if (field === "name" && isRegister) valid = V.name(value ?? name);
        else if (field === "phone" && isRegister) valid = V.phone(value ?? phone);
        else if (field === "regRole" && isRegister) valid = V.req(value ?? regRole);
        else if (field === "confirmPw" && isRegister) {
            const v = value ?? confirmPw;
            valid = v === password && v !== "";
        }
        setErrors((prev) => ({ ...prev, [field]: !valid }));
        return valid;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMsg({ text: "", kind: "ok" });

        const nextErrors = {
            email: !V.email(email),
            password: !(isRegister ? V.pw(password) : password.length > 0)
        };
        if (isRegister) {
            nextErrors.name = !V.name(name);
            nextErrors.phone = !V.phone(phone);
            nextErrors.regRole = !V.req(regRole);
            nextErrors.confirmPw = !(confirmPw === password && confirmPw !== "");
        }

        setErrors(nextErrors);
        const hasError = Object.values(nextErrors).some(Boolean);
        if (hasError) {
            setTimeout(() => {
                const bad = formRef.current?.querySelector(".f.bad input, .f.bad select, .f.bad textarea");
                bad?.focus();
            }, 0);
            return;
        }

        setSubmitting(true);
        try {
            if (isRegister) {
                const data = await register({
                    name: name.trim(),
                    email: email.trim(),
                    password,
                    phone: phone.trim(),
                    role: regRole,
                    address: address.trim(),
                    locale_code: lang
                });
                setMsg({ text: "Account created and signed in.", kind: "ok" });
                navigate(getRedirectPath(data.user.role), { replace: true });
            } else {
                const data = await login(email.trim(), password);
                setMsg({ text: "Logged in successfully.", kind: "ok" });
                navigate(getRedirectPath(data.user.role), { replace: true });
            }
        } catch (err) {
            setMsg({ text: err.message || "Authentication failed.", kind: "bad" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <>
            <h1 id="auth-title">{isRegister ? t("register_title", "Register") : t("login_title", "Login")}</h1>
            <p className="lead">Sign in to book rural clinic visits, check request approvals, or manage clinic slots.</p>

            <div className="split">
                <div>
                    <div className="tabs">
                        <button type="button" className={!isRegister ? "on" : ""} onClick={() => switchMode(false)}>
                            {t("tab_login", "Login")}
                        </button>
                        <button type="button" className={isRegister ? "on" : ""} onClick={() => switchMode(true)}>
                            {t("tab_register", "Register")}
                        </button>
                    </div>

                    <StatusMessage message={msg.text} kind={msg.kind} />

                    <form ref={formRef} className="card-form" onSubmit={handleSubmit} noValidate>
                        {isRegister && (
                            <div id="reg-fields">
                                <div className={`f${errors.name ? " bad" : ""}`}>
                                    <label htmlFor="an">{t("lbl_full_name", "Full name")}</label>
                                    <input
                                        id="an"
                                        type="text"
                                        autoComplete="name"
                                        value={name}
                                        aria-invalid={errors.name ? "true" : "false"}
                                        onChange={(e) => setName(e.target.value)}
                                        onBlur={() => validateSingle("name")}
                                    />
                                    <div className="err">{t("err_name")}</div>
                                </div>

                                <div className="row">
                                    <div className={`f${errors.phone ? " bad" : ""}`}>
                                        <label htmlFor="ap">{t("lbl_mobile", "Mobile number")}</label>
                                        <input
                                            id="ap"
                                            type="tel"
                                            inputMode="numeric"
                                            maxLength={10}
                                            value={phone}
                                            aria-invalid={errors.phone ? "true" : "false"}
                                            onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                                            onBlur={() => validateSingle("phone")}
                                        />
                                        <div className="err">{t("err_phone")}</div>
                                    </div>

                                    <div className={`f${errors.regRole ? " bad" : ""}`}>
                                        <label htmlFor="ar">{t("lbl_register_as", "Register as")}</label>
                                        <select
                                            id="ar"
                                            value={regRole}
                                            aria-invalid={errors.regRole ? "true" : "false"}
                                            onChange={(e) => {
                                                setRegRole(e.target.value);
                                                validateSingle("regRole", e.target.value);
                                            }}
                                        >
                                            <option value="">Select role</option>
                                            <option value="Patient">Patient</option>
                                            <option value="Clinic Staff">Clinic Staff</option>
                                        </select>
                                        <div className="err">{t("err_role")}</div>
                                    </div>
                                </div>

                                <div className="f">
                                    <label htmlFor="aaddr">{t("lbl_address", "Village / Address")}</label>
                                    <input
                                        id="aaddr"
                                        type="text"
                                        autoComplete="street-address"
                                        maxLength={160}
                                        value={address}
                                        onChange={(e) => setAddress(e.target.value)}
                                    />
                                    <div className="hint">Optional village or street name</div>
                                </div>
                            </div>
                        )}

                        <div className={`f${errors.email ? " bad" : ""}`}>
                            <label htmlFor="ae">{t("lbl_email", "Email")}</label>
                            <input
                                id="ae"
                                type="email"
                                autoComplete="email"
                                value={email}
                                aria-invalid={errors.email ? "true" : "false"}
                                onChange={(e) => setEmail(e.target.value)}
                                onBlur={() => validateSingle("email")}
                            />
                            <div className="err">{t("err_email")}</div>
                        </div>

                        <div className={`f${errors.password ? " bad" : ""}`}>
                            <label htmlFor="aw">{t("lbl_password", "Password")}</label>
                            <input
                                id="aw"
                                type="password"
                                autoComplete={isRegister ? "new-password" : "current-password"}
                                value={password}
                                aria-invalid={errors.password ? "true" : "false"}
                                onChange={(e) => setPassword(e.target.value)}
                                onBlur={() => validateSingle("password")}
                            />
                            {isRegister && <div className="hint">{t("hint_pw")}</div>}
                            <div className="err">{t("err_pw")}</div>
                        </div>

                        {isRegister && (
                            <div className={`f${errors.confirmPw ? " bad" : ""}`}>
                                <label htmlFor="ac">{t("lbl_confirm_pw", "Confirm password")}</label>
                                <input
                                    id="ac"
                                    type="password"
                                    autoComplete="new-password"
                                    value={confirmPw}
                                    aria-invalid={errors.confirmPw ? "true" : "false"}
                                    onChange={(e) => setConfirmPw(e.target.value)}
                                    onBlur={() => validateSingle("confirmPw")}
                                />
                                <div className="err">{t("err_cpw")}</div>
                            </div>
                        )}

                        <button className="btn" type="submit" disabled={submitting}>
                            {isRegister ? t("btn_create_account", "Create account") : t("btn_login", "Login")}
                        </button>
                    </form>
                </div>

                <aside className="stack">
                    <div className="card">
                        <h3>Role-based access</h3>
                        <ul className="info-list">
                            <li>
                                <strong>Patients:</strong> Browse nearby clinics, book free time slots, cancel or reschedule
                                visits, and receive status alerts.
                            </li>
                            <li>
                                <strong>Clinic Staff:</strong> Approve or reject appointment requests with notes, manage
                                doctors, and create free slots.
                            </li>
                            <li>
                                <strong>Admin:</strong> Manage user roles, clinics, services, and public health articles.
                            </li>
                        </ul>
                    </div>

                    <div className="card">
                        <h3>Quick links</h3>
                        <p>You can explore clinic schedules and emergency health tips even before signing in.</p>
                        <div className="card-actions">
                            <Link className="btn ghost sm" to="/clinics">
                                {t("nav_clinics", "Find clinics")}
                            </Link>
                            <Link className="btn ghost sm" to="/health">
                                {t("nav_health", "Health info")}
                            </Link>
                        </div>
                    </div>
                </aside>
            </div>
        </>
    );
}
