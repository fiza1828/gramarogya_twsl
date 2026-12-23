import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LanguageProvider } from "./context/LanguageContext";
import { AuthProvider } from "./context/AuthContext";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import ClinicsPage from "./pages/ClinicsPage";
import ClinicDetailsPage from "./pages/ClinicDetailsPage";
import BookPage from "./pages/BookPage";
import AppointmentsPage from "./pages/AppointmentsPage";
import StaffPage from "./pages/StaffPage";
import AdminPage from "./pages/AdminPage";
import HealthPage from "./pages/HealthPage";

export default function App() {
    return (
        <LanguageProvider>
            <AuthProvider>
                <BrowserRouter>
                    <Routes>
                        <Route element={<Layout />}>
                            <Route path="/" element={<HomePage />} />
                            <Route path="/login" element={<LoginPage />} />
                            <Route path="/clinics" element={<ClinicsPage />} />
                            <Route path="/clinics/:id" element={<ClinicDetailsPage />} />
                            <Route path="/clinic-details" element={<ClinicDetailsPage />} />
                            <Route path="/book" element={<BookPage />} />
                            <Route path="/health" element={<HealthPage />} />
                            <Route
                                path="/appointments"
                                element={
                                    <ProtectedRoute>
                                        <AppointmentsPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/staff"
                                element={
                                    <ProtectedRoute allowedRoles={["Clinic Staff", "Admin"]}>
                                        <StaffPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin"
                                element={
                                    <ProtectedRoute allowedRoles={["Admin"]}>
                                        <AdminPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Route>
                    </Routes>
                </BrowserRouter>
            </AuthProvider>
        </LanguageProvider>
    );
}
