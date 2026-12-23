
import { useEffect, useMemo, useState } from "react";

import {
  FiPlus,
  FiSearch,
  FiFilter,
  FiRefreshCw,
  FiDroplet,
  FiActivity,
  FiUsers,
  FiTrendingUp,
  FiEye,
  FiEdit2,
  FiTrash2,
  FiCalendar,
  FiAlertCircle,
} from "react-icons/fi";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

import RecordMilkModal from "../components/milk/RecordMilkModal";

import { useAuth } from "../context/AuthContext";
import { hasPermission, PERMISSIONS } from "../utils/permissions";

import { getAnimals } from "../services/herd.service";

import {
  getMilkRecords,
  getMilkSummary,
  getMilkAnalytics,
  getMilkYieldAlerts,
  deleteMilkRecord,
} from "../services/milk.service";

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getInitialStartDate = () => {
  const date = new Date();
  date.setDate(date.getDate() - 29);
  return getLocalDate(date);
};

const initialFilters = {
  start_date: getInitialStartDate(),
  end_date: getLocalDate(),
};

const formatDate = (date) => {
  if (!date) return "—";

  const value = String(date).slice(0, 10);
  const parsedDate = new Date(`${value}T00:00:00`);

  if (Number.isNaN(parsedDate.getTime())) return value;

  return parsedDate.toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatLitres = (value) => {
  const number = Number(value || 0);

  return number.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const getAnimalName = (animal) =>
  animal?.name || animal?.tag_number || "Unknown Animal";

export default function MilkPage() {
  const { user, logout } = useAuth();

  const [animals, setAnimals] = useState([]);
  const [records, setRecords] = useState([]);

  const [summary, setSummary] = useState({});
  const [analytics, setAnalytics] = useState({});
  const [yieldAlerts, setYieldAlerts] = useState([]);
  const [yieldRule, setYieldRule] = useState(null);

  const [filters, setFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);

  const [search, setSearch] = useState("");
  const [animalFilter, setAnimalFilter] = useState("ALL");
  const [sessionFilter, setSessionFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const canRecordMilk = hasPermission(user, PERMISSIONS.RECORD_MILK);

  const canManageMilk = [
    "ADMINISTRATOR",
    "FARM_OWNER",
    "FARM_MANAGER",
  ].includes(user?.role);

  const canDeleteMilk = [
    "ADMINISTRATOR",
    "FARM_OWNER",
  ].includes(user?.role);

  const loadMilkData = async (dateFilters = appliedFilters) => {
    try {
      setLoading(true);
      setError("");

      const [animalData, recordData, summaryData, analyticsData, alertData] =
        await Promise.all([
          getAnimals(),
          getMilkRecords(dateFilters),
          getMilkSummary(dateFilters),
          getMilkAnalytics(dateFilters),
          getMilkYieldAlerts(),
        ]);

      setAnimals(animalData);
      setRecords(recordData);
      setSummary(summaryData.summary || {});
      setAnalytics(analyticsData.analytics || {});
      setYieldAlerts(Array.isArray(alertData.alerts) ? alertData.alerts : []);
      setYieldRule(alertData.rule || null);
    } catch (err) {
      console.error("Failed to load milk production data:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load milk production records. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMilkData(initialFilters);
  }, []);

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  const handleFilterChange = (event) => {
    const { name, value } = event.target;

    setFilters((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleApplyFilters = (event) => {
    event.preventDefault();

    if (
      filters.start_date &&
      filters.end_date &&
      filters.start_date > filters.end_date
    ) {
      setError("Start date cannot be later than end date.");
      return;
    }

    setError("");
    setAppliedFilters({ ...filters });
    loadMilkData(filters);
  };

  const handleResetFilters = () => {
    setFilters(initialFilters);
    setAppliedFilters(initialFilters);
    setAnimalFilter("ALL");
    setSessionFilter("ALL");
    setSearch("");
    loadMilkData(initialFilters);
  };

  const handleMilkSaved = () => {
    loadMilkData(appliedFilters);
  };

  const handleDeleteRecord = async (record) => {
    const confirmed = window.confirm(
      `Delete the milk record for ${
        record.tag_number || "this animal"
      } dated ${formatDate(record.record_date)}? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setError("");

      await deleteMilkRecord(record.milk_record_id);

      await loadMilkData(appliedFilters);
    } catch (err) {
      console.error("Failed to delete milk record:", err);

      setError(
        err.response?.data?.message ||
          "Unable to delete this milk record."
      );
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const searchText = search.trim().toLowerCase();

      const matchesSearch =
        !searchText ||
        record.tag_number?.toLowerCase().includes(searchText) ||
        record.animal_name?.toLowerCase().includes(searchText) ||
        record.recorded_by_name?.toLowerCase().includes(searchText);

      const matchesAnimal =
        animalFilter === "ALL" ||
        String(record.animal_id) === animalFilter;

      const matchesSession =
        sessionFilter === "ALL" ||
        record.session === sessionFilter;

      return matchesSearch && matchesAnimal && matchesSession;
    });
  }, [records, search, animalFilter, sessionFilter]);

  const totalLitres = Number(summary.total_litres || 0);
  const totalRecords = Number(summary.total_records || 0);
  const producingAnimals = Number(summary.animals_producing || 0);
  const dailyAverage = Number(analytics.average_daily_litres || 0);

  const highestProducingAnimal =
    analytics.highest_producing_animal;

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

        <div className="dashboard-content milk-content">
          {/* Page heading */}
          <section className="milk-page-heading">
            <div>
              <span className="welcome-label">
                FARM OPERATIONS
              </span>

              <h2>Milk Production</h2>

              <p>
                Record, monitor and analyse daily milk production
                across your farm.
              </p>
            </div>

            {canRecordMilk && (
              <button
                type="button"
                className="herd-add-button"
                onClick={() => {
                  setSelectedRecord(null);
                  setShowRecordModal(true);
                }}
              >
                <FiPlus />
                Record Milk
              </button>
            )}
          </section>

          {/* Summary cards */}
          <section className="herd-summary-grid milk-summary-grid">
            <article className="herd-summary-card">
              <div className="herd-summary-icon green">
                <FiDroplet />
              </div>

              <div>
                <span>Total Milk Produced</span>
                <strong>{formatLitres(totalLitres)} L</strong>
              </div>
            </article>

            <article className="herd-summary-card">
              <div className="herd-summary-icon blue">
                <FiActivity />
              </div>

              <div>
                <span>Production Records</span>
                <strong>{totalRecords}</strong>
              </div>
            </article>

            <article className="herd-summary-card">
              <div className="herd-summary-icon purple">
                <FiUsers />
              </div>

              <div>
                <span>Producing Animals</span>
                <strong>{producingAnimals}</strong>
              </div>
            </article>

            <article className="herd-summary-card">
              <div className="herd-summary-icon orange">
                <FiTrendingUp />
              </div>

              <div>
                <span>Average Daily Production</span>
                <strong>{formatLitres(dailyAverage)} L</strong>
              </div>
            </article>
          </section>

          <section
            className={`decision-panel yield-watch-panel ${yieldAlerts.length ? "has-alerts" : "is-clear"}`}
            aria-labelledby="yield-watch-title"
          >
            <div className="decision-panel-heading">
              <div>
                <h2 id="yield-watch-title"><FiAlertCircle /> Yield watch</h2>
                <p>
                  {yieldRule?.description ||
                    "Compare recent average daily yield with each animal’s preceding baseline."}
                </p>
              </div>
              <span className={`decision-badge ${yieldAlerts.length ? "overdue" : "active"}`}>
                {yieldAlerts.length} {yieldAlerts.length === 1 ? "alert" : "alerts"}
              </span>
            </div>

            {yieldAlerts.length === 0 ? (
              <p className="decision-clear-state">
                <FiDroplet /> No significant drops were found among animals with sufficient recent and baseline records.
              </p>
            ) : (
              <div className="yield-alert-list">
                {yieldAlerts.map((alert) => (
                  <article className="yield-alert-item" key={alert.animal_id}>
                    <div className="yield-animal">
                      <strong>{alert.animal_name || "Unnamed animal"}</strong>
                      <small>{alert.tag_number || `Animal ${alert.animal_id}`}</small>
                    </div>
                    <div className="yield-metric">
                      <span>Recent daily average</span>
                      <strong>{formatLitres(alert.recent_average_litres)} L</strong>
                    </div>
                    <div className="yield-metric">
                      <span>Previous baseline</span>
                      <strong>{formatLitres(alert.baseline_average_litres)} L</strong>
                    </div>
                    <div className="yield-metric drop">
                      <span>Yield reduction</span>
                      <strong>−{formatLitres(alert.drop_percent)}%</strong>
                    </div>
                    <button
                      type="button"
                      className="herd-refresh-button"
                      onClick={() => {
                        setAnimalFilter(String(alert.animal_id));
                        setSessionFilter("ALL");
                        setSearch("");
                        document.getElementById("milk-records")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                    >
                      Show records
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Highest producing animal */}
          {highestProducingAnimal && (
            <section className="milk-highest-card">
              <div className="milk-highest-icon">
                <FiTrendingUp />
              </div>

              <div>
                <span>TOP PRODUCING ANIMAL</span>

                <h3>
                  {getAnimalName(highestProducingAnimal)}
                </h3>

                <p>
                  {formatLitres(
                    highestProducingAnimal.total_litres
                  )}{" "}
                  litres recorded during the selected period.
                </p>
              </div>
            </section>
          )}

          {/* Date filters */}
          <section className="milk-filter-panel">
            <div className="milk-section-heading">
              <div>
                <h3>Production Overview</h3>
                <p>Choose a date range to view production data.</p>
              </div>

              <button
                type="button"
                className="herd-refresh-button"
                onClick={() => loadMilkData(appliedFilters)}
                disabled={loading}
              >
                <FiRefreshCw
                  className={loading ? "refresh-spinning" : ""}
                />
                Refresh
              </button>
            </div>

            <form
              className="milk-date-filters"
              onSubmit={handleApplyFilters}
            >
              <div className="milk-filter-field">
                <label htmlFor="milk-start-date">
                  Start Date
                </label>

                <div className="milk-date-input">
                  <FiCalendar />

                  <input
                    id="milk-start-date"
                    type="date"
                    name="start_date"
                    value={filters.start_date}
                    onChange={handleFilterChange}
                    required
                  />
                </div>
              </div>

              <div className="milk-filter-field">
                <label htmlFor="milk-end-date">
                  End Date
                </label>

                <div className="milk-date-input">
                  <FiCalendar />

                  <input
                    id="milk-end-date"
                    type="date"
                    name="end_date"
                    value={filters.end_date}
                    onChange={handleFilterChange}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="milk-apply-button"
                disabled={loading}
              >
                Apply Dates
              </button>

              <button
                type="button"
                className="milk-reset-button"
                onClick={handleResetFilters}
                disabled={loading}
              >
                Reset
              </button>
            </form>
          </section>

          {/* Records table */}
          <section id="milk-records" className="herd-directory-panel milk-records-panel">
            <div className="herd-directory-header">
              <div>
                <h3>Milk Production Records</h3>

                <p>
                  Showing {filteredRecords.length} of{" "}
                  {records.length} records
                </p>
              </div>

              <button
                type="button"
                className="herd-refresh-button"
                onClick={() => loadMilkData(appliedFilters)}
                disabled={loading}
              >
                <FiRefreshCw
                  className={loading ? "refresh-spinning" : ""}
                />
                Refresh
              </button>
            </div>

            <div className="milk-toolbar">
              <div className="herd-search">
                <FiSearch />

                <input
                  type="search"
                  placeholder="Search by animal or recorder..."
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                />
              </div>

              <div className="milk-record-filters">
                <div>
                  <FiFilter />

                  <select
                    value={animalFilter}
                    onChange={(event) =>
                      setAnimalFilter(event.target.value)
                    }
                    aria-label="Filter by animal"
                  >
                    <option value="ALL">All Animals</option>

                    {animals.map((animal) => (
                      <option
                        key={animal.animal_id}
                        value={String(animal.animal_id)}
                      >
                        {animal.tag_number}
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  value={sessionFilter}
                  onChange={(event) =>
                    setSessionFilter(event.target.value)
                  }
                  aria-label="Filter by session"
                >
                  <option value="ALL">All Sessions</option>
                  <option value="MORNING">Morning</option>
                  <option value="EVENING">Evening</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            {error && (
              <div className="milk-page-error">
                <FiAlertCircle />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="dashboard-state">
                <div className="dashboard-loader" />
                <p>Loading milk production records...</p>
              </div>
            ) : error && records.length === 0 ? (
              <div className="dashboard-error">
                <p>{error}</p>

                <button
                  type="button"
                  onClick={() => loadMilkData(appliedFilters)}
                >
                  Try Again
                </button>
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="herd-empty-state">
                <FiDroplet size={35} />

                <h3>No milk records found</h3>

                <p>
                  {records.length === 0
                    ? "No milk production records exist for this date range."
                    : "Try changing your search or filters."}
                </p>

                {canRecordMilk && records.length === 0 && (
                  <button
                    type="button"
                    className="herd-add-button"
                    onClick={() => {
                      setSelectedRecord(null);
                      setShowRecordModal(true);
                    }}
                  >
                    <FiPlus />
                    Record First Milk Production
                  </button>
                )}
              </div>
            ) : (
              <div className="herd-table-wrapper">
                <table className="herd-table milk-table">
                  <thead>
                    <tr>
                      <th>Animal</th>
                      <th>Recording Date</th>
                      <th>Session</th>
                      <th>Quantity</th>
                      <th>Recorded By</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRecords.map((record) => (
                      <tr key={record.milk_record_id}>
                        <td>
                          <div className="herd-animal-name">
                            <div className="herd-animal-avatar milk-animal-avatar">
                              <FiDroplet />
                            </div>

                            <div>
                              <strong>
                                {record.animal_name ||
                                  "Unnamed Animal"}
                              </strong>

                              <small>
                                {record.tag_number || "No tag"}
                              </small>
                            </div>
                          </div>
                        </td>

                        <td>{formatDate(record.record_date)}</td>

                        <td>
                          <span className="milk-session-badge">
                            {record.session
                              ? record.session.charAt(0) +
                                record.session
                                  .slice(1)
                                  .toLowerCase()
                              : "Unspecified"}
                          </span>
                        </td>

                        <td>
                          <strong className="milk-quantity">
                            {formatLitres(
                              record.quantity_litres
                            )}{" "}
                            L
                          </strong>
                        </td>

                        <td>
                          {record.recorded_by_name || "—"}
                        </td>

                        <td>
                          <div className="herd-action-buttons">
                            {canManageMilk && (
                              <button
                                type="button"
                                className="herd-edit-button"
                                title="Edit milk record"
                                onClick={() => {
                                  setSelectedRecord(record);
                                  setShowRecordModal(true);
                                }}
                              >
                                <FiEdit2 />
                              </button>
                            )}

                            {canDeleteMilk && (
                              <button
                                type="button"
                                className="milk-delete-button"
                                title="Delete milk record"
                                onClick={() =>
                                  handleDeleteRecord(record)
                                }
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
        </div>
      </main>

      <MobileNavigation />

      {showRecordModal && (
        <RecordMilkModal
          onClose={() => {
            setShowRecordModal(false);
            setSelectedRecord(null);
          }}
          onMilkSaved={handleMilkSaved}
          animals={animals}
          record={selectedRecord}
        />
      )}
    </div>
  );
}
