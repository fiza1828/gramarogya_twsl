import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { V } from "../lib/validation";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import StatusMessage from "../components/StatusMessage";
import StatusBadge from "../components/StatusBadge";

const DEFAULT_SERVICES = ["General", "Vaccination", "Maternal care", "First aid", "Child care", "Diagnostics"];

export default function AdminPage() {
    const { user: currentUser } = useAuth();
    const { t } = useLanguage();

    const [activeTab, setActiveTab] = useState("users");
    const [msg, setMsg] = useState({ text: "", kind: "ok" });

    // Users state
    const [users, setUsers] = useState([]);
    const [loadingUsers, setLoadingUsers] = useState(true);
    const [roleDrafts, setRoleDrafts] = useState({});

    // Clinics state
    const [clinics, setClinics] = useState([]);
    const [loadingClinics, setLoadingClinics] = useState(true);
    const [servicesList, setServicesList] = useState(DEFAULT_SERVICES);
    const [clId, setClId] = useState("");
    const [clName, setClName] = useState("");
    const [clAddress, setClAddress] = useState("");
    const [clDistrict, setClDistrict] = useState("");
    const [clPhone, setClPhone] = useState("");
    const [clTimings, setClTimings] = useState("");
    const [clStatus, setClStatus] = useState("Active");
    const [clServices, setClServices] = useState([]);
    const [clErrors, setClErrors] = useState({});

    // Health info state
    const [healthTopics, setHealthTopics] = useState([]);
    const [loadingHealth, setLoadingHealth] = useState(true);
    const [hiId, setHiId] = useState("");
    const [hiTitle, setHiTitle] = useState("");
    const [hiCat, setHiCat] = useState("");
    const [hiContent, setHiContent] = useState("");
    const [hiErrors, setHiErrors] = useState({});

    useEffect(() => {
        document.title = "Admin Dashboard - Gram Arogya";
    }, []);

    const loadUsers = useCallback(async () => {
        setLoadingUsers(true);
        try {
            const data = await apiFetch("/api/auth/users");
            const list = Array.isArray(data) ? data : [];
            setUsers(list);
            setRoleDrafts(Object.fromEntries(list.map((u) => [u.user_id, u.role])));
        } catch (err) {
            setUsers([]);
            setMsg({ text: err.message, kind: "bad" });
        } finally {
            setLoadingUsers(false);
        }
    }, []);

    const loadClinics = useCallback(async () => {
        setLoadingClinics(true);
        try {
            const data = await apiFetch("/api/clinics?all=1");
            const list = Array.isArray(data) ? data : [];
            setClinics(list);
            const fromClinics = list.flatMap((c) => c.serviceNames || []);
            setServicesList([...new Set([...DEFAULT_SERVICES, ...fromClinics])].sort());
        } catch (err) {
            setClinics([]);
            setMsg({ text: err.message, kind: "bad" });
        } finally {
            setLoadingClinics(false);
        }
    }, []);

    const loadHealthInfo = useCallback(async () => {
        setLoadingHealth(true);
        try {
            const data = await apiFetch("/api/health");
            setHealthTopics(Array.isArray(data) ? data : []);
        } catch (err) {
            setHealthTopics([]);
            setMsg({ text: err.message, kind: "bad" });
        } finally {
            setLoadingHealth(false);
        }
    }, []);

    useEffect(() => {
        Promise.all([loadUsers(), loadClinics(), loadHealthInfo()]);
    }, [loadUsers, loadClinics, loadHealthInfo]);

    const switchTab = (tab) => {
        setActiveTab(tab);
        setMsg({ text: "", kind: "ok" });
    };

    const handleRoleSave = async (uid) => {
        const newRole = roleDrafts[uid];
        if (!newRole) return;
        try {
            await apiFetch(`/api/auth/users/${uid}/role`, {
                method: "PATCH",
                body: JSON.stringify({ role: newRole })
            });
            setMsg({ text: `User role updated to ${newRole}.`, kind: "ok" });
            await loadUsers();
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const resetClinicForm = () => {
        setClId("");
        setClName("");
        setClAddress("");
        setClDistrict("");
        setClPhone("");
        setClTimings("");
        setClStatus("Active");
        setClServices([]);
        setClErrors({});
    };

    const toggleServiceCheckbox = (svcName) => {
        setClServices((prev) =>
            prev.includes(svcName) ? prev.filter((s) => s !== svcName) : [...prev, svcName]
        );
    };

    const handleClinicSave = async (e) => {
        e.preventDefault();
        const nextErrors = {
            name: clName.trim().length < 3,
            address: !V.req(clAddress),
            district: !V.req(clDistrict),
            phone: !V.req(clPhone),
            timings: !V.req(clTimings)
        };
        setClErrors(nextErrors);
        if (Object.values(nextErrors).some(Boolean)) return;

        const address = clAddress.trim();
        const district = clDistrict.trim();
        const addrParts = address.split(",").map((s) => s.trim()).filter(Boolean);
        const location = addrParts.length ? addrParts[addrParts.length - 1] : district;

        const payload = {
            clinic_name: clName.trim(),
            address,
            district,
            location,
            contact_number: clPhone.trim(),
            timings: clTimings.trim(),
            available_services: clServices.join(", "),
            status: clStatus
        };

        try {
            await apiFetch(clId ? `/api/clinics/${Number(clId)}` : "/api/clinics", {
                method: clId ? "PUT" : "POST",
                body: JSON.stringify(payload)
            });
            setMsg({ text: clId ? "Clinic updated." : "Clinic added.", kind: "ok" });
            resetClinicForm();
            await loadClinics();
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const handleClinicToggleStatus = async (c) => {
        const nextStatus = c.status === "Active" ? "Inactive" : "Active";
        try {
            await apiFetch(`/api/clinics/${c.clinic_id}`, {
                method: "PUT",
                body: JSON.stringify({
                    clinic_name: c.name || c.clinic_name,
                    district: c.district,
                    location: c.location || c.district,
                    address: c.address,
                    contact_number: c.phone || c.contact_number,
                    timings: c.timings,
                    available_services: c.available_services || (c.serviceNames || []).join(", "),
                    status: nextStatus
                })
            });
            setMsg({ text: "Clinic status updated.", kind: "ok" });
            await loadClinics();
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const resetHealthForm = () => {
        setHiId("");
        setHiTitle("");
        setHiCat("");
        setHiContent("");
        setHiErrors({});
    };

    const handleHealthSave = async (e) => {
        e.preventDefault();
        const nextErrors = {
            title: hiTitle.trim().length < 3,
            cat: !V.req(hiCat),
            content: hiContent.trim().length < 10
        };
        setHiErrors(nextErrors);
        if (Object.values(nextErrors).some(Boolean)) return;

        const payload = {
            title: hiTitle.trim(),
            category: hiCat.trim(),
            content: hiContent.trim()
        };

        try {
            await apiFetch(hiId ? `/api/health/${Number(hiId)}` : "/api/health", {
                method: hiId ? "PUT" : "POST",
                body: JSON.stringify(payload)
            });
            setMsg({ text: hiId ? "Health topic updated." : "Health topic added.", kind: "ok" });
            resetHealthForm();
            await loadHealthInfo();
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    const handleHealthDelete = async (id) => {
        if (!window.confirm("Delete this health topic?")) return;
        try {
            await apiFetch(`/api/health/${id}`, { method: "DELETE" });
            setMsg({ text: "Health topic deleted.", kind: "ok" });
            await loadHealthInfo();
        } catch (err) {
            setMsg({ text: err.message, kind: "bad" });
        }
    };

    return (
        <>
            <h1>{t("admin_title")}</h1>
            <p className="lead">Manage user roles, rural clinics and services, and public health information.</p>

            <div className="tabs">
                <button
                    type="button"
                    className={activeTab === "users" ? "on" : ""}
                    onClick={() => switchTab("users")}
                >
                    {t("admin_tab_users")}
                </button>
                <button
                    type="button"
                    className={activeTab === "clinics" ? "on" : ""}
                    onClick={() => switchTab("clinics")}
                >
                    {t("admin_tab_clinics")}
                </button>
                <button
                    type="button"
                    className={activeTab === "health" ? "on" : ""}
                    onClick={() => switchTab("health")}
                >
                    {t("admin_tab_health")}
                </button>
            </div>

            <StatusMessage message={msg.text} kind={msg.kind} />

            {activeTab === "users" && (
                <section>
                    {loadingUsers ? (
                        <div className="empty">Loading users...</div>
                    ) : !users.length ? (
                        <div className="empty">No users found.</div>
                    ) : (
                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Email &amp; Phone</th>
                                        <th>Address</th>
                                        <th>Role</th>
                                        <th>Update role</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.map((u) => {
                                        const isSelf = u.user_id === currentUser?.user_id;
                                        return (
                                            <tr key={u.user_id}>
                                                <td>
                                                    <strong>{u.name}</strong>
                                                </td>
                                                <td>
                                                    {u.email}
                                                    <div className="hint">{u.phone}</div>
                                                </td>
                                                <td>{u.address || "-"}</td>
                                                <td>
                                                    <span className="tag">{u.role}</span>
                                                </td>
                                                <td>
                                                    <div className="inline-actions">
                                                        <select
                                                            className="role-select"
                                                            aria-label={`Role for ${u.name}`}
                                                            disabled={isSelf}
                                                            value={roleDrafts[u.user_id] || u.role}
                                                            onChange={(e) =>
                                                                setRoleDrafts((prev) => ({
                                                                    ...prev,
                                                                    [u.user_id]: e.target.value
                                                                }))
                                                            }
                                                        >
                                                            <option value="Patient">Patient</option>
                                                            <option value="Clinic Staff">Clinic Staff</option>
                                                            <option value="Admin">Admin</option>
                                                        </select>
                                                        {isSelf ? (
                                                            <span className="hint">Current admin</span>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="btn sm"
                                                                onClick={() => handleRoleSave(u.user_id)}
                                                            >
                                                                Save
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {activeTab === "clinics" && (
                <section>
                    <div className="stack">
                        <form className="card-form" onSubmit={handleClinicSave} noValidate>
                            <h2>{clId ? "Edit clinic" : "Add clinic"}</h2>
                            <div className="row">
                                <div className={`f${clErrors.name ? " bad" : ""}`}>
                                    <label htmlFor="cl-name">Clinic name</label>
                                    <input
                                        id="cl-name"
                                        type="text"
                                        value={clName}
                                        onChange={(e) => setClName(e.target.value)}
                                    />
                                    <div className="err">Enter clinic name (at least 3 characters).</div>
                                </div>
                                <div className={`f${clErrors.address ? " bad" : ""}`}>
                                    <label htmlFor="cl-address">Address / Village</label>
                                    <input
                                        id="cl-address"
                                        type="text"
                                        value={clAddress}
                                        onChange={(e) => setClAddress(e.target.value)}
                                    />
                                    <div className="err">Enter address.</div>
                                </div>
                            </div>
                            <div className="row">
                                <div className={`f${clErrors.district ? " bad" : ""}`}>
                                    <label htmlFor="cl-district">District</label>
                                    <input
                                        id="cl-district"
                                        type="text"
                                        value={clDistrict}
                                        onChange={(e) => setClDistrict(e.target.value)}
                                    />
                                    <div className="err">Enter district.</div>
                                </div>
                                <div className={`f${clErrors.phone ? " bad" : ""}`}>
                                    <label htmlFor="cl-phone">Phone</label>
                                    <input
                                        id="cl-phone"
                                        type="text"
                                        placeholder="0836-2000111"
                                        value={clPhone}
                                        onChange={(e) => setClPhone(e.target.value)}
                                    />
                                    <div className="err">Enter phone number.</div>
                                </div>
                            </div>
                            <div className="row">
                                <div className={`f${clErrors.timings ? " bad" : ""}`}>
                                    <label htmlFor="cl-timings">Timings</label>
                                    <input
                                        id="cl-timings"
                                        type="text"
                                        placeholder="9:00 AM - 5:00 PM"
                                        value={clTimings}
                                        onChange={(e) => setClTimings(e.target.value)}
                                    />
                                    <div className="err">Enter timings.</div>
                                </div>
                                <div className="f">
                                    <label htmlFor="cl-status">Status</label>
                                    <select id="cl-status" value={clStatus} onChange={(e) => setClStatus(e.target.value)}>
                                        <option value="Active">Active</option>
                                        <option value="Inactive">Inactive</option>
                                    </select>
                                </div>
                            </div>
                            <div className="f">
                                <label>Services offered</label>
                                <div className="checkbox-grid">
                                    {servicesList.map((svc) => (
                                        <label key={svc} className="checkbox-item">
                                            <input
                                                type="checkbox"
                                                checked={clServices.some((s) => s.toLowerCase() === svc.toLowerCase())}
                                                onChange={() => toggleServiceCheckbox(svc)}
                                            />
                                            {svc}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="card-actions">
                                <button type="submit" className="btn sm">
                                    Save clinic
                                </button>
                                {clId && (
                                    <button type="button" className="btn ghost sm" onClick={resetClinicForm}>
                                        Cancel edit
                                    </button>
                                )}
                            </div>
                        </form>

                        {loadingClinics ? (
                            <div className="empty">Loading clinics...</div>
                        ) : (
                            <div className="table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Clinic</th>
                                            <th>District &amp; Phone</th>
                                            <th>Timings</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {clinics.map((c) => {
                                            const sNames = (c.serviceNames || []).join(", ");
                                            return (
                                                <tr key={c.clinic_id}>
                                                    <td>
                                                        <strong>{c.name || c.clinic_name}</strong>
                                                        <div className="hint">{c.address}</div>
                                                        {sNames && <div className="hint">{sNames}</div>}
                                                    </td>
                                                    <td>
                                                        {c.district}
                                                        <div className="hint">{c.phone || c.contact_number}</div>
                                                    </td>
                                                    <td>{c.timings}</td>
                                                    <td>
                                                        <StatusBadge status={c.status} translate={false} />
                                                    </td>
                                                    <td>
                                                        <div className="inline-actions">
                                                            <button
                                                                type="button"
                                                                className="btn ghost sm"
                                                                onClick={() => {
                                                                    setClId(String(c.clinic_id));
                                                                    setClName(c.name || c.clinic_name);
                                                                    setClAddress(c.address);
                                                                    setClDistrict(c.district);
                                                                    setClPhone(c.phone || c.contact_number);
                                                                    setClTimings(c.timings);
                                                                    setClStatus(c.status);
                                                                    setClServices(c.serviceNames || []);
                                                                    setClErrors({});
                                                                }}
                                                            >
                                                                Edit
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn sm"
                                                                onClick={() => handleClinicToggleStatus(c)}
                                                            >
                                                                {c.status === "Active" ? "Deactivate" : "Activate"}
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {activeTab === "health" && (
                <section>
                    <div className="stack">
                        <form className="card-form" onSubmit={handleHealthSave} noValidate>
                            <h2>{hiId ? "Edit health topic" : "Add health topic"}</h2>
                            <div className="row">
                                <div className={`f${hiErrors.title ? " bad" : ""}`}>
                                    <label htmlFor="hi-title">Title</label>
                                    <input
                                        id="hi-title"
                                        type="text"
                                        value={hiTitle}
                                        onChange={(e) => setHiTitle(e.target.value)}
                                    />
                                    <div className="err">Enter title (at least 3 characters).</div>
                                </div>
                                <div className={`f${hiErrors.cat ? " bad" : ""}`}>
                                    <label htmlFor="hi-cat">Category</label>
                                    <input
                                        id="hi-cat"
                                        type="text"
                                        placeholder="Immunisation, First Aid, Child Care"
                                        value={hiCat}
                                        onChange={(e) => setHiCat(e.target.value)}
                                    />
                                    <div className="err">Enter category.</div>
                                </div>
                            </div>
                            <div className={`f${hiErrors.content ? " bad" : ""}`}>
                                <label htmlFor="hi-content">Content</label>
                                <textarea
                                    id="hi-content"
                                    rows={3}
                                    value={hiContent}
                                    onChange={(e) => setHiContent(e.target.value)}
                                />
                                <div className="err">Enter guidance content (at least 10 characters).</div>
                            </div>
                            <div className="card-actions">
                                <button type="submit" className="btn sm">
                                    Save topic
                                </button>
                                {hiId && (
                                    <button type="button" className="btn ghost sm" onClick={resetHealthForm}>
                                        Cancel edit
                                    </button>
                                )}
                            </div>
                        </form>

                        {loadingHealth ? (
                            <div className="empty">Loading health topics...</div>
                        ) : !healthTopics.length ? (
                            <div className="empty">No health topics found.</div>
                        ) : (
                            <div className="table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Title</th>
                                            <th>Category</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {healthTopics.map((h) => (
                                            <tr key={h.info_id}>
                                                <td>
                                                    <strong>{h.title}</strong>
                                                    <div className="hint">{h.content}</div>
                                                </td>
                                                <td>
                                                    <span className="tag">{h.category}</span>
                                                </td>
                                                <td>
                                                    <div className="inline-actions">
                                                        <button
                                                            type="button"
                                                            className="btn ghost sm"
                                                            onClick={() => {
                                                                setHiId(String(h.info_id));
                                                                setHiTitle(h.title);
                                                                setHiCat(h.category);
                                                                setHiContent(h.content);
                                                                setHiErrors({});
                                                            }}
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn danger sm"
                                                            onClick={() => handleHealthDelete(h.info_id)}
                                                        >
                                                            Delete
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </section>
            )}
        </>
    );
}
