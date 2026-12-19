import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
  Mail,
  User,
  Phone,
  MapPin,
  Sprout,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import {
  registerUser,
  createFarm,
} from "../services/auth.service";

export default function AuthPage() {
    const { login } = useAuth();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState("login");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [accountCreated, setAccountCreated] = useState(false);

    const [form, setForm] = useState({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        farm_name: "",
        location: "",
        contact_phone: "",
    });

    const updateField = (event) => {
        setForm({
            ...form,
            [event.target.name]: event.target.value,
        });
    };

    const handleLogin = async (event) => {
        event.preventDefault();
        setError("");
        setMessage("");
        setLoading(true);

        try {
            await login({
                email: form.email,
                password: form.password,
            });

            navigate("/dashboard", { replace: true });
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to sign in. Please check your credentials.",
            );
        } finally {
            setLoading(false);
        }
    };

    const handleRegistration = async (event) => {
        event.preventDefault();
        setError("");
        setMessage("");
        setLoading(true);

        try {
            if (!accountCreated) {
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
            setError(
                err.response?.data?.message ||
                (accountCreated
                    ? "Your account is ready, but farm setup failed. Please try submitting again."
                    : "Registration failed. Please check your details and try again."),
            );
        } finally {
            setLoading(false);
        }
    };

    const switchTab = (tab) => {
        setActiveTab(tab);
        setError("");
        setMessage("");
    };

    const isRegister = activeTab === "register";

    return (
        <main className="auth-page">
            <section className="auth-card">
                <div className="auth-brand">
                    <div className="brand-icon">
                        <Leaf size={28} />
                    </div>

                    <h1>Smart Shamba</h1>
                    <p>Your herd's daily companion</p>
                </div>

                <div className="auth-tabs">
                    <button
                        type="button"
                        className={!isRegister ? "active" : ""}
                        onClick={() => switchTab("login")}
                    >
                        Sign In
                    </button>

                    <button
                        type="button"
                        className={isRegister ? "active" : ""}
                        onClick={() => switchTab("register")}
                    >
                        Register Farm
                    </button>
                </div>

                <div className="auth-heading">
                    <h2>
                        {isRegister
                            ? accountCreated
                                ? "Complete Your Farm Setup"
                                : "Create Your Farm Account"
                            : "Welcome Back"}
                    </h2>

                    <p>
                        {isRegister
                            ? "Get started with smarter farm management."
                            : "Sign in to manage your farm and herd."}
                    </p>
                </div>

                {error && (
                    <div className="auth-alert error-alert">
                        {error}
                    </div>
                )}

                {message && (
                    <div className="auth-alert success-alert">
                        {message}
                    </div>
                )}

                {!isRegister ? (
                    <form onSubmit={handleLogin} className="auth-form">
                        <label htmlFor="login-email">Email Address</label>

                        <div className="auth-input">
                            <Mail size={18} />
                            <input
                                id="login-email"
                                type="email"
                                name="email"
                                placeholder="Enter your email"
                                value={form.email}
                                onChange={updateField}
                                required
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
                                value={form.password}
                                onChange={updateField}
                                required
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={
                                    showPassword ? "Hide password" : "Show password"
                                }
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>

                        <div className="auth-forgot">
                            <button
                                type="button"
                                onClick={() =>
                                    setMessage(
                                        "Password recovery is not available yet. Please contact your system administrator.",
                                    )
                                }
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
                            Managers, workers and veterinary officers can sign in with
                            their assigned credentials.
                        </p>
                    </form>
                ) : (
                    <form onSubmit={handleRegistration} className="auth-form">
                        {!accountCreated && (
                            <>
                                <label htmlFor="full-name">Full Name</label>

                                <div className="auth-input">
                                    <User size={18} />
                                    <input
                                        id="full-name"
                                        name="full_name"
                                        placeholder="Your full name"
                                        value={form.full_name}
                                        onChange={updateField}
                                        required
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
                                        required
                                        minLength={8}
                                    />

                                    <button
                                        type="button"
                                        className="password-toggle"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={
                                            showPassword ? "Hide password" : "Show password"
                                        }
                                    >
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </>
                        )}

                        <div className="farm-form-divider">
                            <Sprout size={19} />
                            <span>Farm Information</span>
                        </div>

                        <label htmlFor="farm-name">Farm Name</label>

                        <div className="auth-input">
                            <Leaf size={18} />
                            <input
                                id="farm-name"
                                name="farm_name"
                                placeholder="Enter your farm name"
                                value={form.farm_name}
                                onChange={updateField}
                                required
                            />
                        </div>

                        <label htmlFor="farm-location">Farm Location</label>

                        <div className="auth-input">
                            <MapPin size={18} />
                            <input
                                id="farm-location"
                                name="location"
                                placeholder="County, town or area"
                                value={form.location}
                                onChange={updateField}
                                required
                            />
                        </div>

                        <label htmlFor="farm-phone">Farm Contact Number</label>

                        <div className="auth-input">
                            <Phone size={18} />
                            <input
                                id="farm-phone"
                                type="tel"
                                name="contact_phone"
                                placeholder="Farm contact number"
                                value={form.contact_phone}
                                onChange={updateField}
                            />
                        </div>

                        <button
                            type="submit"
                            className="auth-submit"
                            disabled={loading}
                        >
                            {loading
                                ? "Please wait..."
                                : accountCreated
                                    ? "Retry Farm Setup"
                                    : "Create Farm Account"}
                        </button>
                    </form>
                )}
            </section>

            <footer className="auth-footer">
                <span>Smart Shamba</span>
                <span>Group 20 · University of Eldoret</span>
            </footer>
        </main>
    );
}
