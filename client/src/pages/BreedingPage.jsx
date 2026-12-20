
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  FiPlus,
  FiSearch,
  FiFilter,
  FiRefreshCw,
  FiHeart,
  FiUsers,
  FiCalendar,
  FiCheckCircle,
  FiAlertCircle,
  FiEdit2,
  FiTrash2,
  FiClipboard,
} from "react-icons/fi";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";
import RecordBreedingModal from "../components/breeding/RecordBreedingModal";

import { useAuth } from "../context/AuthContext";
import { getAnimals } from "../services/herd.service";

import {
  getBreedingEvents,
  getBreedingSummary,
  deleteBreedingEvent,
} from "../services/breeding.service";

const canManageBreeding = (role) =>
  ["ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"].includes(role);

const canDeleteBreeding = (role) =>
  ["ADMINISTRATOR", "FARM_OWNER"].includes(role);

const EVENT_LABELS = {
  HEAT: "Heat Detection",
  SERVICE: "Service",
  PREGNANCY_CHECK: "Pregnancy Check",
  CALVING: "Calving",
  OTHER: "Other",
};

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getInitialFilters = () => {
  const end = new Date();
  const start = new Date();

  start.setDate(start.getDate() - 29);

  return {
    start_date: getLocalDate(start),
    end_date: getLocalDate(end),
  };
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatNumber = (value) =>
  new Intl.NumberFormat("en-KE", {
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const getAnimalName = (record) =>
  record.animal_name ||
  record.tag_number ||
  `Animal #${record.animal_id}`;

export default function BreedingPage() {
  const { user, logout } = useAuth();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [animals, setAnimals] = useState([]);
  const [records, setRecords] = useState([]);

  const [summary, setSummary] = useState({
    total_events: 0,
    animals_involved: 0,
    heat_events: 0,
    service_events: 0,
    pregnancy_checks: 0,
    calving_events: 0,
    other_events: 0,
    upcoming_due_events: 0,
    overdue_due_events: 0,
  });

  const [eventsByType, setEventsByType] = useState([]);
  const [animalActivity, setAnimalActivity] = useState([]);

  const initialFilters = useMemo(() => getInitialFilters(), []);

  const [filters, setFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);

  const [search, setSearch] = useState("");
  const [animalFilter, setAnimalFilter] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const canManage = canManageBreeding(user?.role);
  const canDelete = canDeleteBreeding(user?.role);

  const loadBreedingData = useCallback(
    async (dateFilters = appliedFilters, showLoader = true) => {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      try {
        const [animalData, recordData, summaryData] =
          await Promise.all([
            getAnimals(),
            getBreedingEvents(dateFilters),
            getBreedingSummary(dateFilters),
          ]);

        setAnimals(Array.isArray(animalData) ? animalData : []);
        setRecords(Array.isArray(recordData) ? recordData : []);

        setSummary(
          summaryData?.summary || {
            total_events: 0,
            animals_involved: 0,
            heat_events: 0,
            service_events: 0,
            pregnancy_checks: 0,
            calving_events: 0,
            other_events: 0,
            upcoming_due_events: 0,
            overdue_due_events: 0,
          }
        );

        setEventsByType(
          Array.isArray(summaryData?.events_by_type)
            ? summaryData.events_by_type
            : []
        );

        setAnimalActivity(
          Array.isArray(summaryData?.animal_activity)
            ? summaryData.animal_activity
            : []
        );
      } catch (err) {
        console.error("Failed to load breeding data:", err);

        setError(
          err.response?.data?.message ||
            "Unable to load breeding records. Please try again."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [appliedFilters]
  );

  useEffect(() => {
    loadBreedingData(appliedFilters);
  }, [appliedFilters, loadBreedingData]);

  const handleApplyFilters = () => {
    if (
      filters.start_date &&
      filters.end_date &&
      filters.start_date > filters.end_date
    ) {
      setError("The start date cannot be after the end date.");
      return;
    }

    setAppliedFilters({ ...filters });
    setError("");
  };

  const handleResetFilters = () => {
    const defaults = getInitialFilters();

    setFilters(defaults);
    setAppliedFilters(defaults);
    setSearch("");
    setAnimalFilter("");
    setEventTypeFilter("");
    setError("");
  };

  const handleRefresh = () => {
    loadBreedingData(appliedFilters, false);
  };

  const handleOpenCreate = () => {
    setSelectedRecord(null);
    setShowModal(true);
  };

  const handleOpenEdit = (record) => {
    setSelectedRecord(record);
    setShowModal(true);
  };

  const handleBreedingSaved = () => {
    setShowModal(false);
    setSelectedRecord(null);
    loadBreedingData(appliedFilters);
  };

  const handleDelete = async (record) => {
    const confirmed = window.confirm(
      `Delete this ${
        EVENT_LABELS[record.event_type] || "breeding"
      } event for ${getAnimalName(record)}? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await deleteBreedingEvent(record.breeding_event_id);
      await loadBreedingData(appliedFilters);
    } catch (err) {
      console.error("Failed to delete breeding event:", err);

      setError(
        err.response?.data?.message ||
          "Unable to delete this breeding event."
      );
    }
  };

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  const availableEventTypes = useMemo(
    () =>
      [...new Set(records.map((record) => record.event_type).filter(Boolean))],
    [records]
  );

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return records.filter((record) => {
      const matchesSearch =
        !query ||
        [
          record.animal_name,
          record.tag_number,
          record.event_type,
          record.sire_reference,
          record.outcome,
          record.notes,
          record.recorded_by_name,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(query)
          );

      const matchesAnimal =
        !animalFilter ||
        String(record.animal_id) === animalFilter;

      const matchesEventType =
        !eventTypeFilter ||
        record.event_type === eventTypeFilter;

      return (
        matchesSearch &&
        matchesAnimal &&
        matchesEventType
      );
    });
  }, [records, search, animalFilter, eventTypeFilter]);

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
          <div className="milk-page-heading">
            <div>
              <span className="dashboard-eyebrow">
                FARM OPERATIONS
              </span>

              <h1>Breeding Management</h1>

              <p>
                Monitor heat detection, breeding services, pregnancy
                checks and expected calving events.
              </p>
            </div>

            <div className="milk-heading-actions">
              <button
                type="button"
                className="milk-reset-button"
                onClick={handleRefresh}
                disabled={refreshing}
              >
                <FiRefreshCw
                  className={refreshing ? "spin" : ""}
                />
                Refresh
              </button>

              {canManage && (
                <button
                  type="button"
                  className="milk-apply-button"
                  onClick={handleOpenCreate}
                >
                  <FiPlus />
                  Record Event
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="milk-page-error">
              <FiAlertCircle />
              <span>{error}</span>

              <button
                type="button"
                onClick={() => setError("")}
                aria-label="Dismiss error"
              >
                ×
              </button>
            </div>
          )}

          <section className="milk-summary-grid">
            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiClipboard />
              </div>

              <div>
                <span>Total Breeding Events</span>
                <strong>{formatNumber(summary.total_events)}</strong>
                <small>Events in selected period</small>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiUsers />
              </div>

              <div>
                <span>Animals Involved</span>
                <strong>{formatNumber(summary.animals_involved)}</strong>
                <small>Unique animals with events</small>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiCalendar />
              </div>

              <div>
                <span>Upcoming Due Dates</span>
                <strong>{formatNumber(summary.upcoming_due_events)}</strong>
                <small>Expected within 30 days</small>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiAlertCircle />
              </div>

              <div>
                <span>Overdue Due Dates</span>
                <strong>{formatNumber(summary.overdue_due_events)}</strong>
                <small>Past expected due date</small>
              </div>
            </div>
          </section>

          <section className="milk-summary-grid breeding-event-summary">
            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiHeart />
              </div>
              <div>
                <span>Heat Events</span>
                <strong>{formatNumber(summary.heat_events)}</strong>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiCheckCircle />
              </div>
              <div>
                <span>Service Events</span>
                <strong>{formatNumber(summary.service_events)}</strong>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiClipboard />
              </div>
              <div>
                <span>Pregnancy Checks</span>
                <strong>{formatNumber(summary.pregnancy_checks)}</strong>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiCalendar />
              </div>
              <div>
                <span>Calving Events</span>
                <strong>{formatNumber(summary.calving_events)}</strong>
              </div>
            </div>
          </section>

          <section className="milk-filter-panel">
            <div className="milk-section-heading">
              <div>
                <h2>
                  <FiCalendar />
                  Reporting Period
                </h2>
                <p>
                  Choose the period used for breeding event summaries.
                </p>
              </div>
            </div>

            <div className="milk-date-filters">
              <label className="milk-filter-field">
                <span>Start date</span>
                <input
                  type="date"
                  className="milk-date-input"
                  value={filters.start_date}
                  max={filters.end_date || undefined}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      start_date: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="milk-filter-field">
                <span>End date</span>
                <input
                  type="date"
                  className="milk-date-input"
                  value={filters.end_date}
                  min={filters.start_date || undefined}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      end_date: event.target.value,
                    }))
                  }
                />
              </label>

              <button
                type="button"
                className="milk-apply-button"
                onClick={handleApplyFilters}
              >
                Apply Filters
              </button>

              <button
                type="button"
                className="milk-reset-button"
                onClick={handleResetFilters}
              >
                Reset
              </button>
            </div>
          </section>

          <section className="feed-breakdown-grid">
            <div className="milk-records-panel feed-breakdown-panel">
              <div className="milk-section-heading">
                <div>
                  <h2>Events by Type</h2>
                  <p>
                    Distribution of breeding activities in the selected period.
                  </p>
                </div>
              </div>

              {loading ? (
                <p className="feed-empty-state">
                  Loading event summary...
                </p>
              ) : eventsByType.length === 0 ? (
                <p className="feed-empty-state">
                  No breeding events recorded for this period.
                </p>
              ) : (
                <div className="feed-breakdown-list">
                  {eventsByType.map((item) => (
                    <div
                      className="feed-breakdown-item"
                      key={item.event_type}
                    >
                      <div>
                        <strong>
                          {EVENT_LABELS[item.event_type] || item.event_type}
                        </strong>
                      </div>

                      <strong>
                        {formatNumber(item.total_events)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="milk-records-panel feed-breakdown-panel">
              <div className="milk-section-heading">
                <div>
                  <h2>Animal Breeding Activity</h2>
                  <p>
                    Animals with the most recent recorded breeding activity.
                  </p>
                </div>
              </div>

              {loading ? (
                <p className="feed-empty-state">
                  Loading animal activity...
                </p>
              ) : animalActivity.length === 0 ? (
                <p className="feed-empty-state">
                  No animal activity available for this period.
                </p>
              ) : (
                <div className="feed-breakdown-list">
                  {animalActivity.slice(0, 6).map((item) => (
                    <div
                      className="feed-breakdown-item"
                      key={item.animal_id}
                    >
                      <div>
                        <strong>
                          {item.animal_name ||
                            item.tag_number ||
                            `Animal #${item.animal_id}`}
                        </strong>

                        <small>
                          Last event: {formatDate(item.last_event_date)}
                        </small>
                      </div>

                      <strong>
                        {formatNumber(item.total_events)} events
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="milk-records-panel breeding-history-panel">
            <div className="milk-section-heading">
              <div>
                <h2>Breeding Event History</h2>
                <p>
                  Review and manage recorded breeding activities.
                </p>
              </div>

              <span className="milk-record-count">
                {filteredRecords.length} events
              </span>
            </div>

            <div className="milk-toolbar">
              <div className="milk-search-box">
                <FiSearch />
                <input
                  type="search"
                  placeholder="Search animal, event, sire or outcome..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>

              <div className="milk-record-filters">
                <label>
                  <FiFilter />

                  <select
                    value={animalFilter}
                    onChange={(event) =>
                      setAnimalFilter(event.target.value)
                    }
                  >
                    <option value="">All animals</option>

                    {animals.map((animal) => (
                      <option
                        key={animal.animal_id}
                        value={String(animal.animal_id)}
                      >
                        {animal.tag_number}
                        {animal.name ? ` - ${animal.name}` : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <select
                    value={eventTypeFilter}
                    onChange={(event) =>
                      setEventTypeFilter(event.target.value)
                    }
                  >
                    <option value="">All event types</option>

                    {availableEventTypes.map((type) => (
                      <option key={type} value={type}>
                        {EVENT_LABELS[type] || type}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {loading ? (
              <div className="feed-empty-state">
                Loading breeding events...
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="breeding-empty-state">
                <div className="breeding-empty-icon">
                  <FiHeart />
                </div>

                <strong>No breeding events found</strong>

                <span>
                  Try changing your filters or record a breeding event.
                </span>

                {canManage && (
                  <button
                    type="button"
                    className="milk-apply-button"
                    onClick={handleOpenCreate}
                  >
                    <FiPlus />
                    Record First Event
                  </button>
                )}
              </div>
            ) : (
              <div className="breeding-table-wrapper">
                <table className="breeding-table">
                  <thead>
                    <tr>
                      <th>EVENT DATE</th>
                      <th>ANIMAL</th>
                      <th>BREEDING ACTIVITY</th>
                      <th>SIRE REFERENCE</th>
                      <th>EXPECTED CALVING</th>
                      <th>OUTCOME</th>
                      <th>RECORDED BY</th>
                      {(canManage || canDelete) && <th>ACTIONS</th>}
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRecords.map((record) => (
                      <tr key={record.breeding_event_id}>
                        <td>
                          <div className="breeding-date-cell">
                            <strong>{formatDate(record.event_date)}</strong>
                            <small>Event date</small>
                          </div>
                        </td>

                        <td>
                          <div className="breeding-animal-cell">
                            <div className="breeding-animal-icon">
                              <FiHeart />
                            </div>

                            <div className="breeding-animal-info">
                              <strong>{getAnimalName(record)}</strong>

                              {record.tag_number && (
                                <small>{record.tag_number}</small>
                              )}
                            </div>
                          </div>
                        </td>

                        <td>
                          <span
                            className={`breeding-event-badge breeding-event-${(
                              record.event_type || "other"
                            ).toLowerCase()}`}
                          >
                            {EVENT_LABELS[record.event_type] ||
                              record.event_type}
                          </span>
                        </td>

                        <td>
                          <span className="breeding-table-text">
                            {record.sire_reference || "—"}
                          </span>
                        </td>

                        <td>
                          <div className="breeding-date-cell">
                            <strong>
                              {record.expected_due_date
                                ? formatDate(record.expected_due_date)
                                : "—"}
                            </strong>

                            <small>Expected date</small>
                          </div>
                        </td>

                        <td>
                          <span className="breeding-outcome-text">
                            {record.outcome || "Not recorded"}
                          </span>
                        </td>

                        <td>
                          <span className="breeding-table-text">
                            {record.recorded_by_name || "—"}
                          </span>
                        </td>

                        {(canManage || canDelete) && (
                          <td>
                            <div className="breeding-actions">
                              {canManage && (
                                <button
                                  type="button"
                                  className="milk-edit-button"
                                  title="Edit breeding event"
                                  aria-label="Edit breeding event"
                                  onClick={() => handleOpenEdit(record)}
                                >
                                  <FiEdit2 />
                                </button>
                              )}

                              {canDelete && (
                                <button
                                  type="button"
                                  className="milk-delete-button"
                                  title="Delete breeding event"
                                  aria-label="Delete breeding event"
                                  onClick={() => handleDelete(record)}
                                >
                                  <FiTrash2 />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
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

      {showModal && (
        <RecordBreedingModal
          onClose={() => {
            setShowModal(false);
            setSelectedRecord(null);
          }}
          onBreedingSaved={handleBreedingSaved}
          animals={animals}
          user={user}
          record={selectedRecord}
        />
      )}
    </div>
  );
}
