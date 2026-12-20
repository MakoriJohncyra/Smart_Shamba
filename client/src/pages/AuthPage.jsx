import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Leaf,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function AuthPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login({ email, password });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const data = err.response?.data;

      setError(
        data?.errors?.[0]?.message ||
          data?.message ||
          "Unable to sign in. Please check your credentials.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <div className="auth-brand">
          <div className="brand-icon">
            <Leaf size={28} />
          </div>

          <h1>Smart Shamba</h1>
          <p>Your herd's daily companion</p>
        </div>

        <div className="auth-heading">
          <h2 id="login-title">Welcome Back</h2>
          <p>Sign in to manage your farm and herd.</p>
        </div>

        {error && (
          <div className="auth-alert error-alert" role="alert">
            {error}
          </div>
        )}
        {loading && (
  <div className="auth-progress" role="status" aria-live="polite">
    <LoaderCircle
      size={17}
      className="auth-spinner"
      aria-hidden="true"
    />
    <span>Signing you in. Please wait...</span>
  </div>
)}

        <form onSubmit={handleLogin} className="auth-form"   aria-busy={loading}>
          <label htmlFor="login-email">Email Address</label>

          <div className="auth-input">
            <Mail size={18} />
            <input
              id="login-email"
              type="email"
              name="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
              autoComplete="email"
              required
              autoFocus
            />
          </div>

          <label htmlFor="login-password">Password</label>

          <div className="auth-input">
            <LockKeyhole size={18} />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              name="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              autoComplete="current-password"
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={
                showPassword ? "Hide password" : "Show password"
              }
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>

          <div className="auth-forgot">
            <button
              type="button"
              onClick={() => navigate("/forgot-password")}
            >
              Forgot Password?
            </button>
          </div>

          <button
            type="submit"
            className="auth-submit"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>

          <p className="auth-helper">
            Access your farm workspace using your registered account.
          </p>
        </form>

        <p className="auth-switch">
            New to Smart Shamba?{" "}
        <Link to="/register">Register a Farm</Link>
        </p>
      </section>

      <footer className="auth-footer">
        <span>Smart Shamba</span>
        <span>Group 20 · University of Eldoret</span>
      </footer>
    </main>
  );
}