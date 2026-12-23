import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ allowedRoles = null, children }) {
    const { isLoggedIn, role, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        return <div className="empty">Checking authentication...</div>;
    }

    if (!isLoggedIn) {
        const next = encodeURIComponent(`${location.pathname}${location.search}`);
        return <Navigate to={`/login?next=${next}`} replace />;
    }

    if (Array.isArray(allowedRoles) && !allowedRoles.includes(role)) {
        return <Navigate to="/?denied=1" replace />;
    }

    return children;
}
