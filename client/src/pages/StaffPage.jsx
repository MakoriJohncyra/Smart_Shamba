import {
  useCallback,
  useEffect,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  FiPlus,
  FiRefreshCw,
  FiUserCheck,
} from "react-icons/fi";

import { useAuth } from "../context/AuthContext";
import { getFarms } from "../services/farm.service";
import {
  cancelStaffInvitation,
  changeStaffRole,
  getStaff,
  inviteStaff,
  resendStaffInvitation,
  updateStaffStatus,
} from "../services/staff.service";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

const EMPTY_FORM = {
  full_name: "",
  email: "",
  phone: "",
  role: "FARM_WORKER",
};

function formatRole(role) {
  return (role || "")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-KE", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function StaffPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdministrator = user?.role === "ADMINISTRATOR";

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [farms, setFarms] = useState([]);
  const [selectedFarmId, setSelectedFarmId] = useState(
    user?.farm_id ? String(user.farm_id) : "",
  );

  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!isAdministrator) return;

    async function loadFarms() {
      try {
        const result = await getFarms();
        setFarms(result);

        if (result.length > 0) {
          setSelectedFarmId((current) =>
            current || String(result[0].farm_id),
          );
        } else {
          setLoading(false);
        }
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Unable to load farms.",
        );
        setLoading(false);
      }
    }

    loadFarms();
  }, [isAdministrator]);

  const loadStaff = useCallback(async () => {
    if (!selectedFarmId) {
      setStaff([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await getStaff(selectedFarmId);
      setStaff(response.staff || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load staff members.",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedFarmId]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    setError("");
  };

  const handleInvite = async (event) => {
    event.preventDefault();
    setActionLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await inviteStaff({
        ...form,
        farm_id: selectedFarmId,
      });

      setMessage(response.message);
      setForm(EMPTY_FORM);
      setShowInviteForm(false);
      await loadStaff();
    } catch (err) {
      const data = err.response?.data;

      setError(
        data?.errors?.[0]?.message ||
          data?.message ||
          "Unable to create the staff invitation.",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const performAction = async (action) => {
    setActionLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await action();
      setMessage(response.message);
      await loadStaff();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to complete the staff action.",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleRoleChange = (member, role) => {
    if (
      !window.confirm(
        `Change ${member.full_name}'s role to ${formatRole(role)}?`,
      )
    ) {
      return;
    }

    performAction(() =>
      changeStaffRole(
        member.user_id,
        role,
        selectedFarmId,
      ),
    );
  };

  const handleStatusChange = (member) => {
    const nextStatus = !member.is_active;
    const action = nextStatus ? "reactivate" : "deactivate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${member.full_name}?`,
      )
    ) {
      return;
    }

    performAction(() =>
      updateStaffStatus(
        member.user_id,
        nextStatus,
        selectedFarmId,
      ),
    );
  };

  const handleCancelInvitation = (member) => {
    if (
      !window.confirm(
        `Cancel the invitation for ${member.full_name}?`,
      )
    ) {
      return;
    }

    performAction(() =>
      cancelStaffInvitation(
        member.user_id,
        selectedFarmId,
      ),
    );
  };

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
          title="Staff & Roles"
          subtitle="Invite staff and control farm-level access."
        />

        <div className="dashboard-content staff-content">
          <section className="herd-page-heading">
            <div>
              <span className="welcome-label">FARM ADMINISTRATION</span>
              <h2>Staff & Roles</h2>
              <p>
                Manage invitations, operational roles, and account access.
              </p>
            </div>

            <button
              type="button"
              className="herd-add-button"
              onClick={() => {
                setShowInviteForm(!showInviteForm);
                setError("");
                setMessage("");
              }}
              disabled={!selectedFarmId}
            >
              <FiPlus />
              {showInviteForm ? "Close Invitation Form" : "Invite Staff"}
            </button>
          </section>

          {isAdministrator && (
            <div className="staff-farm-selector">
              <label htmlFor="staff-farm">Farm</label>
              <select
                id="staff-farm"
                value={selectedFarmId}
                onChange={(event) =>
                  setSelectedFarmId(event.target.value)
                }
              >
                <option value="">Select a farm</option>
                {farms.map((farm) => (
                  <option
                    key={farm.farm_id}
                    value={farm.farm_id}
                  >
                    {farm.farm_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {message && (
            <div className="auth-alert success-alert" role="status">
              {message}
            </div>
          )}

          {error && (
            <div className="auth-alert error-alert" role="alert">
              {error}
            </div>
          )}

          {showInviteForm && (
            <form
              className="staff-invite-form"
              onSubmit={handleInvite}
              aria-busy={actionLoading}
            >
              <div>
                <h3>Invite a staff member</h3>
                <p>
                  The recipient will receive an email with a secure,
                  single-use activation link.
                </p>
              </div>

              <label>
                Full Name
                <input
                  name="full_name"
                  value={form.full_name}
                  onChange={updateForm}
                  minLength={2}
                  maxLength={150}
                  required
                />
              </label>

              <label>
                Email Address
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={updateForm}
                  required
                />
              </label>

              <label>
                Phone Number
                <input
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={updateForm}
                  minLength={7}
                  maxLength={30}
                />
              </label>

              <label>
                Staff Role
                <select
                  name="role"
                  value={form.role}
                  onChange={updateForm}
                  required
                >
                  <option value="FARM_MANAGER">Farm Manager</option>
                  <option value="FARM_WORKER">Farm Worker</option>
                  <option value="VET_OFFICER">
                    Veterinary Officer
                  </option>
                </select>
              </label>

              <button
                type="submit"
                className="herd-add-button"
                disabled={actionLoading}
              >
                {actionLoading
                  ? "Sending Invitation..."
                  : "Send Invitation"}
              </button>
            </form>
          )}

          <section className="herd-directory-panel">
            <div className="herd-directory-header">
              <div>
                <h3>Farm Staff</h3>
                <p>{staff.length} accounts in this farm</p>
              </div>

              <button
                type="button"
                className="herd-refresh-button"
                onClick={loadStaff}
                disabled={loading}
              >
                <FiRefreshCw />
                Refresh
              </button>
            </div>

            {loading ? (
              <div className="dashboard-state" role="status">
                <div className="dashboard-loader" />
                <p>Loading staff...</p>
              </div>
            ) : staff.length === 0 ? (
              <div className="herd-empty-state">
                <FiUserCheck size={35} />
                <h3>No staff accounts found</h3>
                <p>Invite your first staff member to get started.</p>
              </div>
            ) : (
              <div className="herd-table-wrapper">
                <table className="herd-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Invitation Expiry</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {staff.map((member) => {
                      const isOwner =
                        member.role === "FARM_OWNER" ||
                        member.role === "ADMINISTRATOR";
                      const isInvited =
                        member.status === "INVITED";

                      return (
                        <tr key={member.user_id}>
                          <td>{member.full_name}</td>
                          <td>{member.email}</td>

                          <td>
                            {isOwner ? (
                              formatRole(member.role)
                            ) : (
                              <select
                                value={member.role}
                                onChange={(event) =>
                                  handleRoleChange(
                                    member,
                                    event.target.value,
                                  )
                                }
                                disabled={actionLoading}
                                aria-label={`Role for ${member.full_name}`}
                              >
                                <option value="FARM_MANAGER">
                                  Farm Manager
                                </option>
                                <option value="FARM_WORKER">
                                  Farm Worker
                                </option>
                                <option value="VET_OFFICER">
                                  Veterinary Officer
                                </option>
                              </select>
                            )}
                          </td>

                          <td>
                            <span
                              className={`staff-status ${member.status.toLowerCase()}`}
                            >
                              {member.status}
                            </span>
                          </td>

                          <td>
                            {isInvited
                              ? formatDate(
                                  member.invitation_expires_at,
                                )
                              : "—"}
                          </td>

                          <td>
                            {isOwner ? (
                              "—"
                            ) : (
                              <div className="staff-actions">
                                {isInvited ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        performAction(() =>
                                          resendStaffInvitation(
                                            member.user_id,
                                            selectedFarmId,
                                          ),
                                        )
                                      }
                                      disabled={actionLoading}
                                    >
                                      Resend
                                    </button>

                                    <button
                                      type="button"
                                      className="danger"
                                      onClick={() =>
                                        handleCancelInvitation(
                                          member,
                                        )
                                      }
                                      disabled={actionLoading}
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    className={
                                      member.is_active
                                        ? "danger"
                                        : ""
                                    }
                                    onClick={() =>
                                      handleStatusChange(member)
                                    }
                                    disabled={actionLoading}
                                  >
                                    {member.is_active
                                      ? "Deactivate"
                                      : "Reactivate"}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <MobileNavigation />
      </main>
    </div>
  );
}