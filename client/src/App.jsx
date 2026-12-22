
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import AuthPage from "./pages/AuthPage";
import RegisterFarmPage from "./pages/RegisterFarmPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import AcceptInvitationPage from "./pages/AcceptInvitationPage";

import DashboardPage from "./pages/DashboardPage";
import HerdPage from "./pages/HerdPage";
import OperationsPage from "./pages/OperationsPage";
import MilkPage from "./pages/MilkPage";
import FeedPage from "./pages/FeedPage";
import BreedingPage from "./pages/BreedingPage";
import HealthPage from "./pages/HealthPage";
import GrowthPage from "./pages/GrowthPage";
import CalvesPage from "./pages/CalvesPage";
import ReportsPage from "./pages/ReportsPage";
import StaffPage from "./pages/StaffPage";
import FinancePage from "./pages/FinancePage";
import SalesPage from "./pages/SalesPage";
import NotificationsPage from "./pages/NotificationsPage";
import SettingsPage from "./pages/SettingsPage";
import HelpPage from "./pages/HelpPage";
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
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route
          path="/accept-invitation"
          element={<AcceptInvitationPage />}
        />

        {/* Authenticated error pages */}
        <Route element={<ProtectedRoute />}>
          <Route
            path="/unauthorized"
            element={<ErrorPage status={403} />}
          />
          <Route path="/help" element={<HelpPage />} />
          <Route
            path="/server-error"
            element={<ErrorPage status={500} />}
          />
        </Route>

        {/* Dashboard */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_DASHBOARD}
            />
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
        </Route>

        {/* Herd Management */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_HERD}
            />
          }
        >
          <Route path="/herd" element={<HerdPage />} />
        </Route>

        {/* Daily Operations */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_MILK}
            />
          }
        >
          <Route path="/operations" element={<OperationsPage />} />
        </Route>

        {/* Calf and Milk Management */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_MILK}
            />
          }
        >
          <Route path="/calves" element={<CalvesPage />} />
          <Route path="/milk" element={<MilkPage />} />
        </Route>

        {/* Feed Management */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_FEED}
            />
          }
        >
          <Route path="/feed" element={<FeedPage />} />
        </Route>

        {/* Breeding Management */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_BREEDING}
            />
          }
        >
          <Route path="/breeding" element={<BreedingPage />} />
        </Route>

        {/* Health and Vaccination */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_HEALTH}
            />
          }
        >
          <Route path="/health" element={<HealthPage />} />
        </Route>

        {/* Growth Monitoring */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_GROWTH}
            />
          }
        >
          <Route path="/growth" element={<GrowthPage />} />
        </Route>

        {/* Reports */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_REPORTS}
            />
          }
        >
          <Route path="/reports" element={<ReportsPage />} />
        </Route>

        {/* Finance Management */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_FINANCE}
            />
          }
        >
          <Route path="/finances" element={<FinancePage />} />
        </Route>

        {/* Sales Records */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_SALES}
            />
          }
        >
          <Route path="/sales" element={<SalesPage />} />
        </Route>

        {/* Staff Management */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.MANAGE_STAFF}
            />
          }
        >
          <Route path="/staff" element={<StaffPage />} />
        </Route>

        {/* Notifications */}
        <Route
          element={
            <ProtectedRoute
              requiredPermission={PERMISSIONS.VIEW_NOTIFICATIONS}
            />
          }
        >
          <Route
            path="/notifications"
            element={<NotificationsPage />}
          />
        </Route>

        {/* Settings - available to all authenticated users */}
        <Route element={<ProtectedRoute />}>
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        {/* Root and unknown routes */}
        <Route
          path="/"
          element={<Navigate to="/login" replace />}
        />

        <Route
          path="*"
          element={<ErrorPage status={404} />}
        />
      </Routes>
    </BrowserRouter>
  );
}
