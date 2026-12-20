import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
} from "lucide-react";

import { acceptStaffInvitation } from "../services/auth.service";

export default function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState(
    token
      ? ""
      : "This invitation is missing its token. Please request a new invitation.",
  );
  const [message, setMessage] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!token) {
      setError("Please request a new staff invitation.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    const passwordIsValid =
      password.length >= 8 &&
      /[A-Z]/.test(password) &&
      /[a-z]/.test(password) &&
      /[0-9]/.test(password);

    if (!passwordIsValid) {
      setError(
        "Password must be at least 8 characters and include uppercase, lowercase, and a number.",
      );
      return;
    }

    setLoading(true);

    try {
      const response = await acceptStaffInvitation({
        token,
        password,
      });

      setMessage(response.message);
      setCompleted(true);
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      const data = err.response?.data;

      setError(
        data?.errors?.[0]?.message ||
          data?.message ||
          "Unable to accept this invitation. Please request a new one.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section
        className="auth-card"
        aria-labelledby="accept-invitation-title"
      >
        <div className="auth-brand">
          <div className="brand-icon">
            <Leaf size={28} />
          </div>

          <h1>Smart Shamba</h1>
          <p>Your herd's daily companion</p>
        </div>

        <div className="auth-heading">
          <h2 id="accept-invitation-title">
            {completed ? "Account activated" : "Accept your invitation"}
          </h2>

          <p>
            {completed
              ? "Your staff account is ready to use."
              : "Create a password to activate your staff account."}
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
          <form
            onSubmit={handleSubmit}
            className="auth-form"
            aria-busy={loading}
          >
            <label htmlFor="invitation-password">Password</label>

            <div className="auth-input">
              <LockKeyhole size={18} />
              <input
                id="invitation-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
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
              >
                {showPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>
            </div>

            <label htmlFor="invitation-confirm-password">
              Confirm Password
            </label>

            <div className="auth-input">
              <LockKeyhole size={18} />
              <input
                id="invitation-confirm-password"
                type={showPassword ? "text" : "password"}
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
              {loading
                ? "Activating account..."
                : "Accept Invitation"}
            </button>

            <p className="auth-helper">
              Use at least 8 characters, including an uppercase letter,
              a lowercase letter, and a number.
            </p>
          </form>
        )}

        <Link
          to={completed ? "/login" : "/"}
          className="auth-back-link"
        >
          {completed ? "Continue to Sign In" : "Back to Smart Shamba"}
        </Link>
      </section>
    </main>
  );
}