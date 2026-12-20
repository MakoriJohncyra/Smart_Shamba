import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import AuthPage from "./pages/AuthPage";
import RegisterFarmPage from "./pages/RegisterFarmPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";

import DashboardPage from "./pages/DashboardPage";
import HerdPage from "./pages/HerdPage";
import MilkPage from "./pages/MilkPage";
import FeedPage from "./pages/FeedPage";
import BreedingPage from "./pages/BreedingPage";

import ErrorPage from "./pages/ErrorPage";
import ProtectedRoute from "./components/ProtectedRoute";
import { PERMISSIONS } from "./utils/permissions";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public authentication routes */}
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<RegisterFarmPage />} />

        <Route
          path="/forgot-password"
          element={<ForgotPasswordPage />}
        />

        <Route
          path="/reset-password"
          element={<ResetPasswordPage />}
        />

        {/* Authenticated error pages */}
        <Route element={<ProtectedRoute />}>
          <Route
            path="/unauthorized"
            element={<ErrorPage status={403} />}
          />

          <Route
            path="/server-error"
            element={<ErrorPage status={500} />}
          />
        </Route>

        {/* Permission-protected application pages */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_DASHBOARD}
            />
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_HERD}
            />
          }
        >
          <Route path="/herd" element={<HerdPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_MILK}
            />
          }
        >
          <Route path="/milk" element={<MilkPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_FEED}
            />
          }
        >
          <Route path="/feed" element={<FeedPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_BREEDING}
            />
          }
        >
          <Route path="/breeding" element={<BreedingPage />} />
        </Route>

        {/* Root and unknown routes */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<ErrorPage status={404} />} />
      </Routes>
    </BrowserRouter>
  );
}