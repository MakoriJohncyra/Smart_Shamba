import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Leaf,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  Sprout,
  User,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { createFarm, registerUser } from "../services/auth.service";

export default function RegisterFarmPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    farm_name: "",
    location: "",
    contact_phone: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const updateField = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (!accountCreated) {
        const passwordIsValid =
          form.password.length >= 8 &&
          /[A-Z]/.test(form.password) &&
          /[a-z]/.test(form.password) &&
          /[0-9]/.test(form.password);

        if (!passwordIsValid) {
          throw new Error(
            "Password must be at least 8 characters and include uppercase, lowercase, and a number.",
          );
        }

        await registerUser({
          full_name: form.full_name,
          email: form.email,
          phone: form.phone,
          password: form.password,
        });

        await login({
          email: form.email,
          password: form.password,
        });

        setAccountCreated(true);
      }

      await createFarm({
        farm_name: form.farm_name,
        location: form.location,
        contact_phone: form.contact_phone || form.phone,
      });

      navigate("/dashboard", { replace: true });
    } catch (err) {
      const data = err.response?.data;

      setError(
        err.message && !err.response
          ? err.message
          : data?.errors?.[0]?.message ||
              data?.message ||
              (accountCreated
                ? "Your account is ready, but farm setup failed. Please submit the farm details again."
                : "Registration failed. Please check your details and try again."),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="register-farm-title">
        <div className="auth-brand">
          <div className="brand-icon">
            <Leaf size={28} />
          </div>

          <h1>Smart Shamba</h1>
          <p>Your herd's daily companion</p>
        </div>

        <div className="auth-heading">
          <h2 id="register-farm-title">
            {accountCreated
              ? "Complete Your Farm Setup"
              : "Create Your Farm Account"}
          </h2>

          <p>
            {accountCreated
              ? "Your account is ready. Submit your farm details to finish."
              : "Get started with smarter farm management."}
          </p>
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
            <span>
              {accountCreated
                ? "Saving your farm details. Please wait..."
                : "Creating your account and farm. Please wait..."}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form" aria-busy={loading}>
          {!accountCreated && (
            <>
              <label htmlFor="register-full-name">Full Name</label>

              <div className="auth-input">
                <User size={18} />
                <input
                  id="register-full-name"
                  name="full_name"
                  placeholder="Your full name"
                  value={form.full_name}
                  onChange={updateField}
                  autoComplete="name"
                  minLength={2}
                  maxLength={150}
                  required
                  autoFocus
                />
              </div>

              <label htmlFor="register-email">Email Address</label>

              <div className="auth-input">
                <Mail size={18} />
                <input
                  id="register-email"
                  type="email"
                  name="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={updateField}
                  autoComplete="email"
                  required
                />
              </div>

              <label htmlFor="register-phone">Phone Number</label>

              <div className="auth-input">
                <Phone size={18} />
                <input
                  id="register-phone"
                  type="tel"
                  name="phone"
                  placeholder="Your phone number"
                  value={form.phone}
                  onChange={updateField}
                  autoComplete="tel"
                  minLength={7}
                  maxLength={30}
                />
              </div>

              <label htmlFor="register-password">Password</label>

              <div className="auth-input">
                <LockKeyhole size={18} />
                <input
                  id="register-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="Create a strong password"
                  value={form.password}
                  onChange={updateField}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              <p className="auth-helper">
                Use at least 8 characters, including an uppercase letter, a
                lowercase letter, and a number.
              </p>
            </>
          )}

          <div className="farm-form-divider">
            <Sprout size={19} />
            <span>Farm Information</span>
          </div>

          <label htmlFor="register-farm-name">Farm Name</label>

          <div className="auth-input">
            <Leaf size={18} />
            <input
              id="register-farm-name"
              name="farm_name"
              placeholder="Enter your farm name"
              value={form.farm_name}
              onChange={updateField}
              required
              autoFocus={accountCreated}
            />
          </div>

          <label htmlFor="register-location">Farm Location</label>

          <div className="auth-input">
            <MapPin size={18} />
            <input
              id="register-location"
              name="location"
              placeholder="County, town or area"
              value={form.location}
              onChange={updateField}
              required
            />
          </div>

          <label htmlFor="register-farm-phone">Farm Contact Number</label>

          <div className="auth-input">
            <Phone size={18} />
            <input
              id="register-farm-phone"
              type="tel"
              name="contact_phone"
              placeholder="Farm contact number"
              value={form.contact_phone}
              onChange={updateField}
              autoComplete="tel"
            />
          </div>

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading
              ? accountCreated
                ? "Saving farm..."
                : "Creating account..."
              : accountCreated
                ? "Complete Farm Setup"
                : "Create Farm Account"}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign In</Link>
        </p>
      </section>

      <footer className="auth-footer">
        <span>Smart Shamba</span>
        <span>Group 20 · University of Eldoret</span>
      </footer>
    </main>
  );
}
