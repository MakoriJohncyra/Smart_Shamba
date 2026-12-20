import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import HerdPage from "./pages/HerdPage";
import MilkPage from "./pages/MilkPage";
import FeedPage from "./pages/FeedPage";
import BreedingPage from "./pages/BreedingPage";
import CalvesPage from "./pages/CalvesPage";

import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ProtectedRoute from "./components/ProtectedRoute";
import RegisterFarmPage from "./pages/RegisterFarmPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/herd" element={<HerdPage />} />
          <Route path="/calves" element={<CalvesPage />} />
          <Route path="/milk" element={<MilkPage />} />
          <Route path="/feed" element={<FeedPage />} />
          <Route path="/breeding" element={<BreedingPage />} />
        </Route>

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/register" element={<RegisterFarmPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}