import { useCallback, useEffect, useMemo, useState } from "react";

import {
  FiPlus,
  FiSearch,
  FiRefreshCw,
  FiUsers,
  FiHeart,
  FiCalendar,
  FiActivity,
  FiCheckCircle,
  FiAlertCircle,
  FiX,
  FiEdit2,
  FiTrash2,
  FiGitBranch,
} from "react-icons/fi";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

import { useAuth } from "../context/AuthContext";
import { getAnimals } from "../services/herd.service";

import {
  getCalves,
  createCalf,
  updateCalf,
  recordCalfWeaning,
  recordCalfHerdEntry,
  deleteCalf,
} from "../services/calf.service";

const canManageCalves = (role) =>
  ["ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"].includes(role);

const canDeleteCalves = (role) =>
  ["ADMINISTRATOR", "FARM_OWNER"].includes(role);

const getLocalDate = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

const toLocalInputDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
};

const formatWeight = (value) => {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  return `${Number(value).toFixed(2)} kg`;
};

const getCalfName = (calf) =>
  calf.calf_name ||
  calf.calf_tag_number ||
  `Calf #${calf.calf_id}`;

const getParentName = (tag, name) => {
  if (!tag) return "Not recorded";

  return name ? `${tag} - ${name}` : tag;
};

const EMPTY_FORM = {
  tag_number: "",
  name: "",
  species: "Cattle",
  breed: "",
  sex: "FEMALE",
  mother_animal_id: "",
  father_animal_id: "",
  birth_date: getLocalDate(),
  birth_weight_kg: "",
  notes: "",
  farm_id: "",
};

export default function CalvesPage() {
  const { user, logout } = useAuth();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [calves, setCalves] = useState([]);
  const [animals, setAnimals] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [sexFilter, setSexFilter] = useState("");
  const [lifecycleFilter, setLifecycleFilter] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState("create");
  const [selectedCalf, setSelectedCalf] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);

  const [weaningForm, setWeaningForm] = useState({
    weaning_date: getLocalDate(),
    weaning_weight_kg: "",
    weaning_notes: "",
  });

  const [herdForm, setHerdForm] = useState({
    herd_entry_date: getLocalDate(),
    herd_entry_notes: "",
  });

  const [saving, setSaving] = useState(false);

  const canManage = canManageCalves(user?.role);
  const canDelete = canDeleteCalves(user?.role);
  const isAdmin = user?.role === "ADMINISTRATOR";

  const loadCalfData = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    setError("");

    try {
      const [calfData, animalData] = await Promise.all([
        getCalves(),
        getAnimals(),
      ]);

      setCalves(Array.isArray(calfData) ? calfData : []);
      setAnimals(Array.isArray(animalData) ? animalData : []);
    } catch (err) {
      console.error("Failed to load calf records:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load calf records. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCalfData();
  }, [loadCalfData]);

  const femaleAnimals = useMemo(
    () =>
      animals.filter(
        (animal) =>
          animal.sex === "FEMALE" &&
          animal.status !== "INACTIVE"
      ),
    [animals]
  );

  const maleAnimals = useMemo(
    () =>
      animals.filter(
        (animal) =>
          animal.sex === "MALE" &&
          animal.status !== "INACTIVE"
      ),
    [animals]
  );

  const filteredCalves = useMemo(() => {
    const query = search.trim().toLowerCase();

    return calves.filter((calf) => {
      const matchesSearch =
        !query ||
        [
          calf.calf_tag_number,
          calf.calf_name,
          calf.calf_breed,
          calf.mother_tag_number,
          calf.mother_name,
          calf.father_tag_number,
          calf.father_name,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(query)
          );

      const matchesSex =
        !sexFilter || calf.calf_sex === sexFilter;

      const isWeaned = Boolean(calf.weaning_date);
      const isInHerd = Boolean(calf.herd_entry_date);

      const matchesLifecycle =
        !lifecycleFilter ||
        (lifecycleFilter === "UNWEANED" && !isWeaned) ||
        (lifecycleFilter === "WEANED" && isWeaned && !isInHerd) ||
        (lifecycleFilter === "IN_HERD" && isInHerd);

      return matchesSearch && matchesSex && matchesLifecycle;
    });
  }, [calves, search, sexFilter, lifecycleFilter]);

  const summary = useMemo(
    () => ({
      total: calves.length,
      male: calves.filter((calf) => calf.calf_sex === "MALE").length,
      female: calves.filter((calf) => calf.calf_sex === "FEMALE").length,
      weaned: calves.filter((calf) => Boolean(calf.weaning_date)).length,
      inHerd: calves.filter((calf) => Boolean(calf.herd_entry_date)).length,
    }),
    [calves]
  );

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  const handleRefresh = () => {
    loadCalfData(false);
  };

  const openCreateModal = () => {
    setSelectedCalf(null);

    setForm({
      ...EMPTY_FORM,
      birth_date: getLocalDate(),
      farm_id: user?.farm_id ? String(user.farm_id) : "",
    });

    setModalType("create");
    setShowModal(true);
    setError("");
    setSuccess("");
  };

  const openEditModal = (calf) => {
    setSelectedCalf(calf);

    setForm({
      tag_number: calf.calf_tag_number || "",
      name: calf.calf_name || "",
      species: calf.calf_species || "Cattle",
      breed: calf.calf_breed || "",
      sex: calf.calf_sex || "FEMALE",
      mother_animal_id: calf.mother_animal_id
        ? String(calf.mother_animal_id)
        : "",
      father_animal_id: calf.father_animal_id
        ? String(calf.father_animal_id)
        : "",
      birth_date: toLocalInputDate(calf.birth_date),
      birth_weight_kg: calf.birth_weight_kg || "",
      notes: calf.notes || "",
      farm_id: String(calf.farm_id || ""),
    });

    setModalType("edit");
    setShowModal(true);
    setError("");
    setSuccess("");
  };

  const openWeaningModal = (calf) => {
    setSelectedCalf(calf);

    setWeaningForm({
      weaning_date: getLocalDate(),
      weaning_weight_kg: "",
      weaning_notes: "",
    });

    setModalType("weaning");
    setShowModal(true);
    setError("");
  };

  const openHerdModal = (calf) => {
    setSelectedCalf(calf);

    setHerdForm({
      herd_entry_date: getLocalDate(),
      herd_entry_notes: "",
    });

    setModalType("herd");
    setShowModal(true);
    setError("");
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setSelectedCalf(null);
    setError("");
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleCreateOrUpdate = async (event) => {
    event.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        tag_number: form.tag_number.trim(),
        name: form.name.trim() || null,
        species: form.species,
        breed: form.breed.trim() || null,
        sex: form.sex,
        mother_animal_id: form.mother_animal_id || null,
        father_animal_id: form.father_animal_id || null,
        birth_date: form.birth_date,
        birth_weight_kg: form.birth_weight_kg || null,
        notes: form.notes.trim() || null,
      };

      if (isAdmin && form.farm_id) {
        payload.farm_id = Number(form.farm_id);
      }

      if (modalType === "create") {
        await createCalf(payload);
        setSuccess("Calf registered successfully.");
      } else {
        await updateCalf(selectedCalf.calf_id, payload);
        setSuccess("Calf information updated successfully.");
      }

      setShowModal(false);
      await loadCalfData(false);
    } catch (err) {
      console.error("Failed to save calf:", err);

      setError(
        err.response?.data?.message ||
          "Unable to save calf information."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleWeaning = async (event) => {
    event.preventDefault();

    setSaving(true);
    setError("");

    try {
      await recordCalfWeaning(selectedCalf.calf_id, {
        weaning_date: weaningForm.weaning_date,
        weaning_weight_kg: weaningForm.weaning_weight_kg || null,
        weaning_notes: weaningForm.weaning_notes.trim() || null,
      });

      setShowModal(false);

      setSuccess(
        `${getCalfName(selectedCalf)} weaning recorded successfully.`
      );

      await loadCalfData(false);
    } catch (err) {
      console.error("Failed to record weaning:", err);

      setError(
        err.response?.data?.message ||
          "Unable to record calf weaning."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleHerdEntry = async (event) => {
    event.preventDefault();

    setSaving(true);
    setError("");

    try {
      await recordCalfHerdEntry(selectedCalf.calf_id, {
        herd_entry_date: herdForm.herd_entry_date,
        herd_entry_notes: herdForm.herd_entry_notes.trim() || null,
      });

      setShowModal(false);

      setSuccess(
        `${getCalfName(selectedCalf)} entered the main herd successfully.`
      );

      await loadCalfData(false);
    } catch (err) {
      console.error("Failed to record herd entry:", err);

      setError(
        err.response?.data?.message ||
          "Unable to record heifer herd entry."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (calf) => {
    const confirmed = window.confirm(
      `Delete the calf record for ${getCalfName(calf)}? The linked animal record will not be deleted.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await deleteCalf(calf.calf_id);

      setSuccess("Calf record deleted successfully.");
      await loadCalfData(false);
    } catch (err) {
      console.error("Failed to delete calf:", err);

      setError(
        err.response?.data?.message ||
          "Unable to delete this calf record."
      );
    }
  };

  const renderLifecycle = (calf) => {
    if (calf.herd_entry_date) {
      return <span className="calf-status in-herd">Main Herd</span>;
    }

    if (calf.weaning_date) {
      return <span className="calf-status weaned">Weaned</span>;
    }

    return <span className="calf-status unweaned">Unweaned</span>;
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
        />

        <div className="dashboard-content calves-content">
          <div className="calves-heading">
            <div>
              <span className="dashboard-eyebrow">HERD MANAGEMENT</span>
              <h1>Calf Management</h1>
              <p>
                Register births, monitor calf development, record weaning
                and transition heifers into the main herd.
              </p>
            </div>

            <div className="calves-heading-actions">
              <button
                type="button"
                className="milk-reset-button"
                onClick={handleRefresh}
                disabled={refreshing}
              >
                <FiRefreshCw className={refreshing ? "spin" : ""} />
                Refresh
              </button>

              {canManage && (
                <button
                  type="button"
                  className="milk-apply-button"
                  onClick={openCreateModal}
                >
                  <FiPlus />
                  Register Calf
                </button>
              )}
            </div>
          </div>

          {error && !showModal && (
            <div className="milk-page-error">
              <FiAlertCircle />
              <span>{error}</span>
              <button type="button" onClick={() => setError("")}>
                ×
              </button>
            </div>
          )}

          {success && (
            <div className="calves-success-message">
              <FiCheckCircle />
              <span>{success}</span>
              <button type="button" onClick={() => setSuccess("")}>
                ×
              </button>
            </div>
          )}

          {/* Calf management summary cards */}
          <section className="calves-summary-grid">
            <div className="calves-summary-card total-calves">
              <div className="calves-summary-top">
                <div className="calves-summary-icon">
                  <FiUsers />
                </div>
                <span className="calves-summary-label">
                  TOTAL REGISTERED
                </span>
              </div>

              <div className="calves-summary-value">
                {summary.total}
              </div>

              <div className="calves-summary-bottom">
                <strong>Total Calves</strong>
                <span>Registered calf records</span>
              </div>
            </div>

            <div className="calves-summary-card female-calves">
              <div className="calves-summary-top">
                <div className="calves-summary-icon">
                  <FiHeart />
                </div>
                <span className="calves-summary-label">
                  FEMALE CALVES
                </span>
              </div>

              <div className="calves-summary-value">
                {summary.female}
              </div>

              <div className="calves-summary-bottom">
                <strong>Female Calves</strong>
                <span>Potential future heifers</span>
              </div>
            </div>

            <div className="calves-summary-card weaned-calves">
              <div className="calves-summary-top">
                <div className="calves-summary-icon">
                  <FiActivity />
                </div>
                <span className="calves-summary-label">
                  WEANING STATUS
                </span>
              </div>

              <div className="calves-summary-value">
                {summary.weaned}
              </div>

              <div className="calves-summary-bottom">
                <strong>Weaned Calves</strong>
                <span>Weaning records completed</span>
              </div>
            </div>

            <div className="calves-summary-card herd-calves">
              <div className="calves-summary-top">
                <div className="calves-summary-icon">
                  <FiCheckCircle />
                </div>
                <span className="calves-summary-label">
                  HERD TRANSITION
                </span>
              </div>

              <div className="calves-summary-value">
                {summary.inHerd}
              </div>

              <div className="calves-summary-bottom">
                <strong>Entered Main Herd</strong>
                <span>Heifer transitions recorded</span>
              </div>
            </div>
          </section>

          <section className="calves-records-panel">
            <div className="calves-panel-heading">
              <div>
                <h2>Calf Register</h2>
                <p>
                  Birth records, parent information and lifecycle progress.
                </p>
              </div>

              <span className="milk-record-count">
                {filteredCalves.length} calves
              </span>
            </div>

            <div className="calves-toolbar">
              <div className="milk-search-box">
                <FiSearch />
                <input
                  type="search"
                  placeholder="Search tag, name, breed or parent..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>

              <div className="calves-filters">
                <select
                  value={sexFilter}
                  onChange={(event) => setSexFilter(event.target.value)}
                  aria-label="Filter by sex"
                >
                  <option value="">All sexes</option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                </select>

                <select
                  value={lifecycleFilter}
                  onChange={(event) =>
                    setLifecycleFilter(event.target.value)
                  }
                  aria-label="Filter by lifecycle"
                >
                  <option value="">All lifecycle stages</option>
                  <option value="UNWEANED">Unweaned</option>
                  <option value="WEANED">Weaned</option>
                  <option value="IN_HERD">Main herd</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="calves-empty-state">
                Loading calf records...
              </div>
            ) : filteredCalves.length === 0 ? (
              <div className="calves-empty-state">
                <FiUsers />
                <h3>No calves found</h3>
                <p>
                  {search || sexFilter || lifecycleFilter
                    ? "Try changing your search or filters."
                    : "Register your first calf to begin tracking calf management."}
                </p>

                {canManage && (
                  <button
                    type="button"
                    className="milk-apply-button"
                    onClick={openCreateModal}
                  >
                    <FiPlus /> Register Calf
                  </button>
                )}
              </div>
            ) : (
              <div className="calves-table-wrapper">
                <table className="calves-table">
                  <thead>
                    <tr>
                      <th>Calf</th>
                      <th>Sex</th>
                      <th>Birth Details</th>
                      <th>Dam</th>
                      <th>Sire</th>
                      <th>Weaning</th>
                      <th>Lifecycle</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredCalves.map((calf) => (
                      <tr key={calf.calf_id}>
                        <td>
                          <div className="calves-animal-cell">
                            <strong>{getCalfName(calf)}</strong>
                            <small>
                              {calf.calf_tag_number || "No tag"}
                            </small>
                            <small>
                              {calf.calf_breed || "Breed not recorded"}
                            </small>
                          </div>
                        </td>

                        <td>
                          <span
                            className={`calf-sex ${
                              calf.calf_sex === "FEMALE"
                                ? "female"
                                : "male"
                            }`}
                          >
                            {calf.calf_sex || "Unknown"}
                          </span>
                        </td>

                        <td>
                          <strong>{formatDate(calf.birth_date)}</strong>
                          <small>
                            {formatWeight(calf.birth_weight_kg)}
                          </small>
                        </td>

                        <td>
                          {getParentName(
                            calf.mother_tag_number,
                            calf.mother_name
                          )}
                        </td>

                        <td>
                          {getParentName(
                            calf.father_tag_number,
                            calf.father_name
                          )}
                        </td>

                        <td>
                          {calf.weaning_date ? (
                            <>
                              <strong>
                                {formatDate(calf.weaning_date)}
                              </strong>
                              <small>
                                {formatWeight(calf.weaning_weight_kg)}
                              </small>
                            </>
                          ) : (
                            "Not recorded"
                          )}
                        </td>

                        <td>{renderLifecycle(calf)}</td>

                        <td>
                          <div className="calves-actions">
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  title="Edit calf"
                                  onClick={() => openEditModal(calf)}
                                >
                                  <FiEdit2 />
                                </button>

                                {!calf.weaning_date && (
                                  <button
                                    type="button"
                                    title="Record weaning"
                                    onClick={() =>
                                      openWeaningModal(calf)
                                    }
                                  >
                                    <FiCalendar />
                                  </button>
                                )}

                                {calf.calf_sex === "FEMALE" &&
                                  !calf.herd_entry_date && (
                                    <button
                                      type="button"
                                      title="Record main herd entry"
                                      onClick={() =>
                                        openHerdModal(calf)
                                      }
                                    >
                                      <FiGitBranch />
                                    </button>
                                  )}
                              </>
                            )}

                            {canDelete && (
                              <button
                                type="button"
                                className="calves-delete-action"
                                title="Delete calf record"
                                onClick={() => handleDelete(calf)}
                              >
                                <FiTrash2 />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="calves-information-panel">
            <div>
              <FiGitBranch />
              <div>
                <h3>Calf lifecycle</h3>
                <p>
                  Calves retain their linked animal records throughout
                  growth, weaning and herd entry. Only female calves can
                  be recorded as entering the main herd.
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>

      <MobileNavigation />

      {showModal && (
        <div
          className="calves-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div className="calves-modal">
            <div className="calves-modal-heading">
              <div>
                <span className="dashboard-eyebrow">
                  CALF MANAGEMENT
                </span>

                <h2>
                  {modalType === "create" && "Register New Calf"}
                  {modalType === "edit" && "Update Calf Details"}
                  {modalType === "weaning" && "Record Calf Weaning"}
                  {modalType === "herd" && "Record Main Herd Entry"}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close modal"
              >
                <FiX />
              </button>
            </div>

            {error && (
              <div className="milk-page-error">
                <FiAlertCircle />
                <span>{error}</span>
              </div>
            )}

            {(modalType === "create" || modalType === "edit") && (
              <form onSubmit={handleCreateOrUpdate}>
                <div className="calves-form-grid">
                  <label>
                    Tag Number *
                    <input
                      name="tag_number"
                      value={form.tag_number}
                      onChange={handleFormChange}
                      required
                      disabled={modalType === "edit"}
                      maxLength={50}
                    />
                  </label>

                  <label>
                    Calf Name
                    <input
                      name="name"
                      value={form.name}
                      onChange={handleFormChange}
                      maxLength={100}
                    />
                  </label>

                  <label>
                    Species *
                    <input
                      name="species"
                      value={form.species}
                      onChange={handleFormChange}
                      required
                    />
                  </label>

                  <label>
                    Breed
                    <input
                      name="breed"
                      value={form.breed}
                      onChange={handleFormChange}
                    />
                  </label>

                  <label>
                    Sex *
                    <select
                      name="sex"
                      value={form.sex}
                      onChange={handleFormChange}
                      required
                      disabled={modalType === "edit"}
                    >
                      <option value="FEMALE">Female</option>
                      <option value="MALE">Male</option>
                      <option value="UNKNOWN">Unknown</option>
                    </select>
                  </label>

                  <label>
                    Birth Date *
                    <input
                      type="date"
                      name="birth_date"
                      value={form.birth_date}
                      max={getLocalDate()}
                      onChange={handleFormChange}
                      required
                    />
                  </label>

                  <label>
                    Birth Weight (kg)
                    <input
                      type="number"
                      name="birth_weight_kg"
                      value={form.birth_weight_kg}
                      onChange={handleFormChange}
                      min="0.01"
                      step="0.01"
                      placeholder="e.g. 32.50"
                    />
                  </label>

                  <label>
                    Dam (Mother)
                    <select
                      name="mother_animal_id"
                      value={form.mother_animal_id}
                      onChange={handleFormChange}
                    >
                      <option value="">Select dam</option>

                      {femaleAnimals.map((animal) => (
                        <option
                          key={animal.animal_id}
                          value={animal.animal_id}
                        >
                          {animal.tag_number} -{" "}
                          {animal.name || "Unnamed"}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Sire (Father)
                    <select
                      name="father_animal_id"
                      value={form.father_animal_id}
                      onChange={handleFormChange}
                    >
                      <option value="">Select sire</option>

                      {maleAnimals.map((animal) => (
                        <option
                          key={animal.animal_id}
                          value={animal.animal_id}
                        >
                          {animal.tag_number} -{" "}
                          {animal.name || "Unnamed"}
                        </option>
                      ))}
                    </select>
                  </label>

                  {isAdmin && (
                    <label>
                      Farm ID *
                      <input
                        type="number"
                        name="farm_id"
                        value={form.farm_id}
                        onChange={handleFormChange}
                        min="1"
                        required
                      />
                    </label>
                  )}
                </div>

                <label className="calves-full-field">
                  Notes
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={handleFormChange}
                    rows="3"
                  />
                </label>

                <div className="calves-modal-actions">
                  <button
                    type="button"
                    className="milk-reset-button"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="milk-apply-button"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : modalType === "create"
                        ? "Register Calf"
                        : "Save Changes"}
                  </button>
                </div>
              </form>
            )}

            {modalType === "weaning" && (
              <form onSubmit={handleWeaning}>
                <p className="calves-modal-description">
                  Recording weaning for{" "}
                  <strong>{getCalfName(selectedCalf)}</strong>.
                </p>

                <div className="calves-form-grid">
                  <label>
                    Weaning Date *
                    <input
                      type="date"
                      value={weaningForm.weaning_date}
                      min={toLocalInputDate(selectedCalf?.birth_date)}
                      max={getLocalDate()}
                      onChange={(event) =>
                        setWeaningForm((current) => ({
                          ...current,
                          weaning_date: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>

                  <label>
                    Weaning Weight (kg)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={weaningForm.weaning_weight_kg}
                      onChange={(event) =>
                        setWeaningForm((current) => ({
                          ...current,
                          weaning_weight_kg: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>

                <label className="calves-full-field">
                  Weaning Notes
                  <textarea
                    rows="3"
                    value={weaningForm.weaning_notes}
                    onChange={(event) =>
                      setWeaningForm((current) => ({
                        ...current,
                        weaning_notes: event.target.value,
                      }))
                    }
                  />
                </label>

                <div className="calves-modal-actions">
                  <button
                    type="button"
                    className="milk-reset-button"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="milk-apply-button"
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Record Weaning"}
                  </button>
                </div>
              </form>
            )}

            {modalType === "herd" && (
              <form onSubmit={handleHerdEntry}>
                <p className="calves-modal-description">
                  Recording main herd entry for{" "}
                  <strong>{getCalfName(selectedCalf)}</strong>.
                  This action is only available for female calves.
                </p>

                <div className="calves-form-grid">
                  <label>
                    Herd Entry Date *
                    <input
                      type="date"
                      value={herdForm.herd_entry_date}
                      min={toLocalInputDate(
                        selectedCalf?.weaning_date ||
                          selectedCalf?.birth_date
                      )}
                      max={getLocalDate()}
                      onChange={(event) =>
                        setHerdForm((current) => ({
                          ...current,
                          herd_entry_date: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>
                </div>

                <label className="calves-full-field">
                  Herd Entry Notes
                  <textarea
                    rows="3"
                    value={herdForm.herd_entry_notes}
                    onChange={(event) =>
                      setHerdForm((current) => ({
                        ...current,
                        herd_entry_notes: event.target.value,
                      }))
                    }
                  />
                </label>

                <div className="calves-modal-actions">
                  <button
                    type="button"
                    className="milk-reset-button"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="milk-apply-button"
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Record Herd Entry"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}