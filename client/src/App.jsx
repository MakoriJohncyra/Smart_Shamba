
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

import ProtectedRoute from "./components/ProtectedRoute";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/herd" element={<HerdPage />} />
          <Route path="/milk" element={<MilkPage />} />
          <Route path="/feed" element={<FeedPage />} />
          <Route path="/breeding" element={<BreedingPage />} />
        </Route>

        <Route path="/" element={<Navigate to="/login" replace />} />

        <Route
          path="*"
          element={<Navigate to="/dashboard" replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}
