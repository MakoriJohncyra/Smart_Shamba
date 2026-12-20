import { useState } from "react";
import { Link } from "react-router-dom";
import { Leaf, Mail } from "lucide-react";
import { requestPasswordReset } from "../services/auth.service";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const response = await requestPasswordReset(email);
      setMessage(response.message);
    } catch (err) {
      const data = err.response?.data;

      setError(
        data?.errors?.[0]?.message ||
          data?.message ||
          "Unable to request a password reset. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section
        className="auth-card"
        aria-labelledby="forgot-password-title"
      >
        <div className="auth-brand">
          <div className="brand-icon">
            <Leaf size={28} />
          </div>

          <h1>Smart Shamba</h1>
          <p>Your herd's daily companion</p>
        </div>

        <div className="auth-heading">
          <h2 id="forgot-password-title">Forgot your password?</h2>
          <p>
            Enter your registered email address. If an active account exists,
            we will send you a password reset link.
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

        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="forgot-email">Email Address</label>

          <div className="auth-input">
            <Mail size={18} />
            <input
              id="forgot-email"
              type="email"
              name="email"
              placeholder="Enter your registered email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
                setMessage("");
              }}
              autoComplete="email"
              required
              autoFocus
            />
          </div>

          <button
            type="submit"
            className="auth-submit"
            disabled={loading}
          >
            {loading ? "Sending reset link..." : "Send Reset Link"}
          </button>

          <p className="auth-helper">
            The reset link expires after 30 minutes. Check your spam folder
            if it does not appear in your inbox.
          </p>
        </form>

        <Link to="/login" className="auth-back-link">
          Back to Sign In
        </Link>
      </section>

      <footer className="auth-footer">
        <span>Smart Shamba</span>
        <span>Group 20 · University of Eldoret</span>
      </footer>
    </main>
  );
}