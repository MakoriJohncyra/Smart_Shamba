import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
} from "lucide-react";
import { resetPassword } from "../services/auth.service";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState(
    token
      ? ""
      : "This reset link is missing its token. Please request a new link.",
  );
  const [message, setMessage] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!token) {
      setError("Please request a new password reset link.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    const meetsRequirements =
      newPassword.length >= 8 &&
      /[A-Z]/.test(newPassword) &&
      /[a-z]/.test(newPassword) &&
      /[0-9]/.test(newPassword);

    if (!meetsRequirements) {
      setError(
        "Password must be at least 8 characters and include uppercase, lowercase, and a number.",
      );
      return;
    }

    setLoading(true);

    try {
      const response = await resetPassword({
        token,
        newPassword,
      });

      setMessage(response.message);
      setCompleted(true);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      const data = err.response?.data;

      setError(
        data?.errors?.[0]?.message ||
          data?.message ||
          "Unable to reset your password. Please request a new link.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section
        className="auth-card"
        aria-labelledby="reset-password-title"
      >
        <div className="auth-brand">
          <div className="brand-icon">
            <Leaf size={28} />
          </div>

          <h1>Smart Shamba</h1>
          <p>Your herd's daily companion</p>
        </div>

        <div className="auth-heading">
          <h2 id="reset-password-title">
            {completed ? "Password updated" : "Choose a new password"}
          </h2>
          <p>
            {completed
              ? "Your previous sessions have been invalidated."
              : "Enter and confirm your new Smart Shamba password."}
          </p>
        </div>

        {error && (
          <div className="auth-alert error-alert" role="alert">
            {error}
          </div>
        )}

        {message && (
          <div className="auth-alert success-alert" role="status">
            {message}
          </div>
        )}

        {!completed && token && (
          <form onSubmit={handleSubmit} className="auth-form">
            <label htmlFor="new-password">New Password</label>

            <div className="auth-input">
              <LockKeyhole size={18} />
              <input
                id="new-password"
                type={showPassword ? "text" : "password"}
                name="newPassword"
                placeholder="Create a strong password"
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  setError("");
                }}
                autoComplete="new-password"
                minLength={8}
                required
                autoFocus
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={
                  showPassword ? "Hide passwords" : "Show passwords"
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

            <label htmlFor="confirm-password">
              Confirm New Password
            </label>

            <div className="auth-input">
              <LockKeyhole size={18} />
              <input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                name="confirmPassword"
                placeholder="Repeat your new password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError("");
                }}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
            >
              {loading ? "Updating password..." : "Reset Password"}
            </button>

            <p className="auth-helper">
              Use at least 8 characters, including an uppercase letter,
              a lowercase letter, and a number.
            </p>
          </form>
        )}

        {!token ? (
          <Link to="/forgot-password" className="auth-back-link">
            Request a New Reset Link
          </Link>
        ) : (
          <Link to="/login" className="auth-back-link">
            {completed ? "Continue to Sign In" : "Back to Sign In"}
          </Link>
        )}
      </section>

      <footer className="auth-footer">
        <span>Smart Shamba</span>
        <span>Group 20 · University of Eldoret</span>
      </footer>
    </main>
  );
}