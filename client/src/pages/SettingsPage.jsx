
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiUser,
  FiLock,
  FiHome,
  FiSave,
  FiRefreshCw,
  FiShield,
  FiCheckCircle,
  FiAlertCircle,
} from "react-icons/fi";

import { useAuth } from "../context/AuthContext";
import { getFarmById } from "../services/farm.service";
import {
  updateProfile,
  changePassword,
  updateFarmDetails,
} from "../services/settings.service";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

export default function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [profile, setProfile] = useState({
    full_name: user?.full_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
  });

  const [farm, setFarm] = useState({
    farm_name: "",
    location: "",
    contact_phone: "",
  });

  const [farmLoading, setFarmLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [farmSaving, setFarmSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [profileMessage, setProfileMessage] = useState({
    type: "",
    text: "",
  });

  const [farmMessage, setFarmMessage] = useState({
    type: "",
    text: "",
  });

  const [passwordMessage, setPasswordMessage] = useState({
    type: "",
    text: "",
  });

  const canEditFarm = ["ADMINISTRATOR", "FARM_OWNER"].includes(user?.role);

  useEffect(() => {
    setProfile({
      full_name: user?.full_name || "",
      email: user?.email || "",
      phone: user?.phone || "",
    });
  }, [user]);

  useEffect(() => {
    const loadFarm = async () => {
      if (!user?.farm_id) {
        setFarmLoading(false);
        return;
      }

      try {
        setFarmLoading(true);

        const farmData = await getFarmById(user.farm_id);

        setFarm({
          farm_name: farmData?.farm_name || "",
          location: farmData?.location || "",
          contact_phone: farmData?.contact_phone || "",
        });
      } catch (error) {
        console.error("Farm details loading failed:", error);

        setFarmMessage({
          type: "error",
          text:
            error.response?.data?.message ||
            "Unable to load your farm details.",
        });
      } finally {
        setFarmLoading(false);
      }
    };

    loadFarm();
  }, [user?.farm_id]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const updateProfileField = (event) => {
    const { name, value } = event.target;

    setProfile((current) => ({
      ...current,
      [name]: value,
    }));

    setProfileMessage({ type: "", text: "" });
  };

  const updateFarmField = (event) => {
    const { name, value } = event.target;

    setFarm((current) => ({
      ...current,
      [name]: value,
    }));

    setFarmMessage({ type: "", text: "" });
  };

  const updatePasswordField = (event) => {
    const { name, value } = event.target;

    setPasswords((current) => ({
      ...current,
      [name]: value,
    }));

    setPasswordMessage({ type: "", text: "" });
  };

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setProfileLoading(true);
    setProfileMessage({ type: "", text: "" });

    try {
      const response = await updateProfile({
        full_name: profile.full_name.trim(),
        email: profile.email.trim(),
        phone: profile.phone.trim(),
      });

      if (response.user) {
        setUser(response.user);
      }

      setProfileMessage({
        type: "success",
        text: response.message || "Your profile has been updated.",
      });
    } catch (error) {
      console.error("Profile update failed:", error);

      setProfileMessage({
        type: "error",
        text:
          error.response?.data?.errors?.[0]?.msg ||
          error.response?.data?.message ||
          "Unable to update your profile. Please try again.",
      });
    } finally {
      setProfileLoading(false);
    }
  };

  const handleFarmSubmit = async (event) => {
    event.preventDefault();

    if (!user?.farm_id) {
      setFarmMessage({
        type: "error",
        text: "Your account is not assigned to a farm.",
      });
      return;
    }

    setFarmSaving(true);
    setFarmMessage({ type: "", text: "" });

    try {
      const response = await updateFarmDetails(user.farm_id, {
        farm_name: farm.farm_name.trim(),
        location: farm.location.trim(),
        contact_phone: farm.contact_phone.trim(),
      });

      const updatedFarm = response.farm;

      if (updatedFarm) {
        setFarm({
          farm_name: updatedFarm.farm_name || "",
          location: updatedFarm.location || "",
          contact_phone: updatedFarm.contact_phone || "",
        });
      }

      setFarmMessage({
        type: "success",
        text: response.message || "Farm details updated successfully.",
      });
    } catch (error) {
      console.error("Farm update failed:", error);

      setFarmMessage({
        type: "error",
        text:
          error.response?.data?.errors?.[0]?.msg ||
          error.response?.data?.message ||
          "Unable to update farm details.",
      });
    } finally {
      setFarmSaving(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    setPasswordMessage({ type: "", text: "" });

    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordMessage({
        type: "error",
        text: "The new password and confirmation do not match.",
      });
      return;
    }

    if (
      passwords.newPassword.length < 8 ||
      !/[A-Z]/.test(passwords.newPassword) ||
      !/[a-z]/.test(passwords.newPassword) ||
      !/[0-9]/.test(passwords.newPassword)
    ) {
      setPasswordMessage({
        type: "error",
        text:
          "Your new password must contain at least 8 characters, an uppercase letter, a lowercase letter and a number.",
      });
      return;
    }

    setPasswordSaving(true);

    try {
      await changePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });

      // The backend invalidates existing tokens after a password change.
      // Remove the old token and clear the authenticated user.
      sessionStorage.removeItem("smart_shamba_token");
      setUser(null);

      navigate("/login", {
        replace: true,
        state: {
          message: "Password changed successfully. Please log in again.",
        },
      });
    } catch (error) {
      console.error("Password change failed:", error);

      setPasswordMessage({
        type: "error",
        text:
          error.response?.data?.errors?.[0]?.msg ||
          error.response?.data?.message ||
          "Unable to change your password. Check your current password and try again.",
      });
    } finally {
      setPasswordSaving(false);
    }
  };

  const roleLabel = user?.role
    ?.replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

  return (
    <div className="dashboard-layout">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={handleLogout}
      />

      <main className="dashboard-main">
        <DashboardHeader
          user={user}
          onMenuClick={() => setSidebarOpen(true)}
          title="Settings"
          subtitle="Manage your account and farm information."
        />

        <div className="settings-content">
          <div className="settings-page-heading">
            <div>
              <span className="settings-eyebrow">ACCOUNT MANAGEMENT</span>
              <h2>Settings</h2>
              <p>
                Keep your personal information and farm details up to date.
              </p>
            </div>

            <div className="settings-role-badge">
              <FiShield size={16} />
              <span>{roleLabel || "User"}</span>
            </div>
          </div>

          <div className="settings-layout">
            <div className="settings-main-column">
              {/* Profile settings */}
              <section className="settings-card">
                <div className="settings-card-heading">
                  <div className="settings-heading-icon">
                    <FiUser size={20} />
                  </div>

                  <div>
                    <h3>Personal Information</h3>
                    <p>Update your account details.</p>
                  </div>
                </div>

                <form onSubmit={handleProfileSubmit}>
                  <div className="settings-form-grid">
                    <div className="settings-field settings-field-full">
                      <label htmlFor="settings-full-name">Full Name</label>
                      <input
                        id="settings-full-name"
                        name="full_name"
                        type="text"
                        value={profile.full_name}
                        onChange={updateProfileField}
                        minLength={2}
                        maxLength={150}
                        autoComplete="name"
                        required
                      />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="settings-email">Email Address</label>
                      <input
                        id="settings-email"
                        name="email"
                        type="email"
                        value={profile.email}
                        onChange={updateProfileField}
                        autoComplete="email"
                        required
                      />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="settings-phone">Phone Number</label>
                      <input
                        id="settings-phone"
                        name="phone"
                        type="tel"
                        value={profile.phone}
                        onChange={updateProfileField}
                        minLength={7}
                        maxLength={30}
                        autoComplete="tel"
                        placeholder="+254..."
                      />
                    </div>
                  </div>

                  {profileMessage.text && (
                    <div
                      className={`settings-message ${profileMessage.type}`}
                      role="status"
                    >
                      {profileMessage.type === "success" ? (
                        <FiCheckCircle />
                      ) : (
                        <FiAlertCircle />
                      )}
                      <span>{profileMessage.text}</span>
                    </div>
                  )}

                  <div className="settings-form-actions">
                    <button
                      type="submit"
                      className="settings-primary-button"
                      disabled={profileLoading}
                    >
                      {profileLoading ? (
                        <FiRefreshCw className="settings-spin" />
                      ) : (
                        <FiSave />
                      )}
                      {profileLoading ? "Saving..." : "Save Profile"}
                    </button>
                  </div>
                </form>
              </section>

              {/* Farm settings */}
              <section className="settings-card">
                <div className="settings-card-heading">
                  <div className="settings-heading-icon farm">
                    <FiHome size={20} />
                  </div>

                  <div>
                    <h3>Farm Information</h3>
                    <p>
                      {canEditFarm
                        ? "Manage your assigned farm details."
                        : "View information about your assigned farm."}
                    </p>
                  </div>
                </div>

                {!user?.farm_id ? (
                  <div className="settings-empty-state">
                    <FiHome size={27} />
                    <h4>No farm assigned</h4>
                    <p>
                      Your account is not currently linked to a farm.
                      Contact your farm administrator if this is unexpected.
                    </p>
                  </div>
                ) : farmLoading ? (
                  <div className="settings-loading">
                    <FiRefreshCw className="settings-spin" />
                    <span>Loading farm information...</span>
                  </div>
                ) : (
                  <form onSubmit={handleFarmSubmit}>
                    <div className="settings-form-grid">
                      <div className="settings-field settings-field-full">
                        <label htmlFor="settings-farm-name">Farm Name</label>
                        <input
                          id="settings-farm-name"
                          name="farm_name"
                          type="text"
                          value={farm.farm_name}
                          onChange={updateFarmField}
                          maxLength={150}
                          required
                          disabled={!canEditFarm}
                        />
                      </div>

                      <div className="settings-field">
                        <label htmlFor="settings-farm-location">
                          Farm Location
                        </label>
                        <input
                          id="settings-farm-location"
                          name="location"
                          type="text"
                          value={farm.location}
                          onChange={updateFarmField}
                          disabled={!canEditFarm}
                          placeholder="Farm location"
                        />
                      </div>

                      <div className="settings-field">
                        <label htmlFor="settings-farm-phone">
                          Farm Contact Phone
                        </label>
                        <input
                          id="settings-farm-phone"
                          name="contact_phone"
                          type="tel"
                          value={farm.contact_phone}
                          onChange={updateFarmField}
                          maxLength={30}
                          disabled={!canEditFarm}
                          placeholder="+254..."
                        />
                      </div>
                    </div>

                    {farmMessage.text && (
                      <div
                        className={`settings-message ${farmMessage.type}`}
                        role="status"
                      >
                        {farmMessage.type === "success" ? (
                          <FiCheckCircle />
                        ) : (
                          <FiAlertCircle />
                        )}
                        <span>{farmMessage.text}</span>
                      </div>
                    )}

                    {canEditFarm && (
                      <div className="settings-form-actions">
                        <button
                          type="submit"
                          className="settings-primary-button"
                          disabled={farmSaving}
                        >
                          {farmSaving ? (
                            <FiRefreshCw className="settings-spin" />
                          ) : (
                            <FiSave />
                          )}
                          {farmSaving ? "Saving..." : "Save Farm Details"}
                        </button>
                      </div>
                    )}

                    {!canEditFarm && (
                      <p className="settings-readonly-note">
                        <FiShield size={15} />
                        Only administrators and farm owners can edit farm
                        information.
                      </p>
                    )}
                  </form>
                )}
              </section>

              {/* Password settings */}
              <section className="settings-card">
                <div className="settings-card-heading">
                  <div className="settings-heading-icon security">
                    <FiLock size={20} />
                  </div>

                  <div>
                    <h3>Change Password</h3>
                    <p>
                      Choose a strong password to protect your account.
                    </p>
                  </div>
                </div>

                <form onSubmit={handlePasswordSubmit}>
                  <div className="settings-form-grid">
                    <div className="settings-field settings-field-full">
                      <label htmlFor="settings-current-password">
                        Current Password
                      </label>
                      <input
                        id="settings-current-password"
                        name="currentPassword"
                        type="password"
                        value={passwords.currentPassword}
                        onChange={updatePasswordField}
                        autoComplete="current-password"
                        required
                      />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="settings-new-password">
                        New Password
                      </label>
                      <input
                        id="settings-new-password"
                        name="newPassword"
                        type="password"
                        value={passwords.newPassword}
                        onChange={updatePasswordField}
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="settings-confirm-password">
                        Confirm New Password
                      </label>
                      <input
                        id="settings-confirm-password"
                        name="confirmPassword"
                        type="password"
                        value={passwords.confirmPassword}
                        onChange={updatePasswordField}
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </div>
                  </div>

                  <p className="settings-password-hint">
                    Use at least 8 characters, including uppercase and
                    lowercase letters and a number.
                  </p>

                  {passwordMessage.text && (
                    <div
                      className={`settings-message ${passwordMessage.type}`}
                      role="alert"
                    >
                      <FiAlertCircle />
                      <span>{passwordMessage.text}</span>
                    </div>
                  )}

                  <div className="settings-form-actions">
                    <button
                      type="submit"
                      className="settings-primary-button"
                      disabled={passwordSaving}
                    >
                      {passwordSaving ? (
                        <FiRefreshCw className="settings-spin" />
                      ) : (
                        <FiLock />
                      )}
                      {passwordSaving ? "Updating..." : "Update Password"}
                    </button>
                  </div>
                </form>
              </section>
            </div>

            {/* Account summary */}
            <aside className="settings-side-column">
              <section className="settings-summary-card">
                <div className="settings-summary-avatar">
                  {user?.full_name
                    ?.split(" ")
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((part) => part[0].toUpperCase())
                    .join("") || "U"}
                </div>

                <h3>{user?.full_name || "Farm User"}</h3>
                <p>{user?.email || "No email available"}</p>

                <span className="settings-summary-role">
                  {roleLabel || "User"}
                </span>

                <div className="settings-summary-divider" />

                <div className="settings-summary-detail">
                  <span>Account ID</span>
                  <strong>{user?.user_id ?? "—"}</strong>
                </div>

                <div className="settings-summary-detail">
                  <span>Farm Assignment</span>
                  <strong>{user?.farm_id ? "Assigned" : "Not assigned"}</strong>
                </div>

                <div className="settings-summary-detail">
                  <span>Account Status</span>
                  <strong className="settings-account-active">
                    Active
                  </strong>
                </div>
              </section>

              <section className="settings-security-card">
                <div className="settings-security-icon">
                  <FiShield size={21} />
                </div>
                <h3>Account Security</h3>
                <p>
                  Keep your password private. Sign out when using a shared
                  device, and never share your login credentials.
                </p>
              </section>
            </aside>
          </div>
        </div>

        <MobileNavigation />
      </main>
    </div>
  );
}
