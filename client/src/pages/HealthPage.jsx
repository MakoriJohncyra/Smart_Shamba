import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiActivity,
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiEdit2,
  FiPlus,
  FiRefreshCw,
  FiShield,
  FiTrash2,
  FiUsers,
  FiX,
} from "react-icons/fi";
import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";
import HealthRecordModal from "../components/animal-care/HealthRecordModal";
import { useAuth } from "../context/AuthContext";
import { getAnimals } from "../services/herd.service";
import {
  deleteHealthRecord,
  deleteVaccinationRecord,
  getHealthRecords,
  getVaccinationRecords,
} from "../services/animal-care.service";
import {
  CARE_DELETE_ROLES,
  CARE_MANAGER_ROLES,
  formatDate,
  getErrorMessage,
  getLocalDate,
  getRecordAnimalLabel,
  isDueSoon,
  isPastDate,
  toInputDate,
} from "../utils/animalCare";

const EMPTY_FILTERS = {
  animal_id: "",
  start_date: "",
  end_date: "",
  status: "ALL",
};

function DueBadge({ date, emptyLabel = "No follow-up" }) {
  if (!date) return <span className="care-status neutral">{emptyLabel}</span>;
  const status = isPastDate(date)
    ? "Overdue"
    : toInputDate(date) === getLocalDate()
      ? "Due today"
      : "Scheduled";
  return (
    <span
      className={`care-status ${status === "Overdue" ? "danger" : status === "Due today" ? "warning" : "success"}`}
    >
      {status}
    </span>
  );
}

function RecordActions({ record, type, canManage, canDelete, busy, onEdit, onDelete }) {
  if (!canManage && !canDelete) return null;
  const id = type === "health" ? record.health_record_id : record.vaccination_record_id;

  return (
    <div className="care-row-actions">
      {canManage && (
        <button
          type="button"
          className="care-icon-button"
          onClick={() => onEdit(record)}
          disabled={busy}
          aria-label={`Edit ${type} record`}
          title={`Edit ${type} record`}
        >
          <FiEdit2 />
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          className="care-icon-button danger"
          onClick={() => onDelete(record)}
          disabled={busy}
          aria-label={`Delete ${type} record ${id}`}
          title={`Delete ${type} record`}
        >
          <FiTrash2 />
        </button>
      )}
    </div>
  );
}

export default function HealthPage() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("health");
  const [animals, setAnimals] = useState([]);
  const [healthRecords, setHealthRecords] = useState([]);
  const [vaccinationRecords, setVaccinationRecords] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [modal, setModal] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const canManage = CARE_MANAGER_ROLES.includes(user?.role);
  const canDelete = CARE_DELETE_ROLES.includes(user?.role);

  useEffect(() => {
    let active = true;
    getAnimals()
      .then((data) => {
        if (active) setAnimals(data);
      })
      .catch((requestError) => {
        if (active) {
          setError(getErrorMessage(requestError, "Unable to load farm animals."));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [health, vaccinations] = await Promise.all([
        getHealthRecords(appliedFilters),
        getVaccinationRecords(appliedFilters),
      ]);
      setHealthRecords(health);
      setVaccinationRecords(vaccinations);
    } catch (requestError) {
      setError(
        getErrorMessage(requestError, "Unable to load animal-care records."),
      );
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const summary = useMemo(
    () => ({
      animalsTreated: new Set(healthRecords.map((record) => record.animal_id)).size,
      followUps: healthRecords.filter((record) => record.follow_up_date).length,
      overdueFollowUps: healthRecords.filter((record) =>
        isPastDate(record.follow_up_date),
      ).length,
      dueVaccinations: vaccinationRecords.filter((record) =>
        isDueSoon(record.next_due_date),
      ).length,
      overdueVaccinations: vaccinationRecords.filter((record) =>
        isPastDate(record.next_due_date),
      ).length,
    }),
    [healthRecords, vaccinationRecords],
  );

  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  };

  const applyFilters = (event) => {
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
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
  };

  const handleSaved = async (message) => {
    setModal(null);
    setSuccess(message);
    await loadRecords();
  };

  const handleDelete = async (type, record) => {
    const isHealth = type === "health";
    const id = isHealth ? record.health_record_id : record.vaccination_record_id;
    const description = isHealth
      ? `health visit dated ${formatDate(record.visit_date)}`
      : `${record.vaccine_name} vaccination dated ${formatDate(record.vaccination_date)}`;

    if (!window.confirm(`Delete this ${description}? This action cannot be undone.`)) {
      return;
    }

    setBusyId(`${type}-${id}`);
    setError("");
    setSuccess("");
    try {
      if (isHealth) {
        await deleteHealthRecord(id);
      } else {
        await deleteVaccinationRecord(id);
      }
      setSuccess(`${isHealth ? "Health" : "Vaccination"} record deleted successfully.`);
      await loadRecords();
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Unable to delete this record."));
    } finally {
      setBusyId(null);
    }
  };

  const records = activeTab === "health" ? healthRecords : vaccinationRecords;
  const isHealth = activeTab === "health";

  const actionProps = (record) => ({
    record,
    type: activeTab,
    canManage,
    canDelete,
    busy: busyId === `${activeTab}-${isHealth ? record.health_record_id : record.vaccination_record_id}`,
    onEdit: (selected) => setModal({ type: activeTab, record: selected }),
    onDelete: (selected) => handleDelete(activeTab, selected),
  });

  return (
    <div className="dashboard-layout">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={logout}
      />
      <main className="dashboard-main">
        <DashboardHeader
          user={user}
          onMenuClick={() => setSidebarOpen(true)}
          title="Health & Vaccination"
          subtitle="Record clinical care and stay ahead of follow-up dates."
        />

        <div className="dashboard-content care-content">
          <section className="care-page-heading">
            <div>
              <span className="care-eyebrow">ANIMAL CARE</span>
              <h1>Health & Vaccination</h1>
              <p>Maintain treatment histories and vaccination schedules for every animal.</p>
            </div>
            <div className="care-heading-actions">
              <button
                type="button"
                className="herd-refresh-button"
                onClick={loadRecords}
                disabled={loading}
              >
                <FiRefreshCw className={loading ? "refresh-spinning" : ""} />
                Refresh
              </button>
              {canManage && (
                <button
                  type="button"
                  className="herd-add-button"
                  onClick={() => setModal({ type: activeTab, record: null })}
                >
                  <FiPlus />
                  {isHealth ? "Record Health Visit" : "Record Vaccination"}
                </button>
              )}
            </div>
          </section>

          {error && (
            <div className="care-alert error" role="alert">
              <FiAlertCircle />
              <span>{error}</span>
              <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
                <FiX />
              </button>
            </div>
          )}
          {success && (
            <div className="care-alert success" role="status">
              <FiCheckCircle />
              <span>{success}</span>
              <button type="button" onClick={() => setSuccess("")} aria-label="Dismiss message">
                <FiX />
              </button>
            </div>
          )}

          <section className="care-summary-grid" aria-label="Animal care summary">
            <article className="care-summary-item">
              <FiActivity />
              <div><span>Health visits</span><strong>{healthRecords.length}</strong></div>
            </article>
            <article className="care-summary-item">
              <FiUsers />
              <div><span>Animals treated</span><strong>{summary.animalsTreated}</strong></div>
            </article>
            <article className="care-summary-item">
              <FiCalendar />
              <div><span>Follow-ups scheduled</span><strong>{summary.followUps}</strong><small>{summary.overdueFollowUps} overdue</small></div>
            </article>
            <article className="care-summary-item">
              <FiShield />
              <div><span>Vaccinations</span><strong>{vaccinationRecords.length}</strong><small>{summary.dueVaccinations} due soon · {summary.overdueVaccinations} overdue</small></div>
            </article>
          </section>

          <div className="care-tabs" role="tablist" aria-label="Animal care record type">
            <button
              type="button"
              role="tab"
              aria-selected={isHealth}
              className={isHealth ? "active" : ""}
              onClick={() => setActiveTab("health")}
            >
              <FiActivity /> Health visits <span>{healthRecords.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isHealth}
              className={!isHealth ? "active" : ""}
              onClick={() => setActiveTab("vaccination")}
            >
              <FiShield /> Vaccinations <span>{vaccinationRecords.length}</span>
            </button>
          </div>

          <section className="care-panel">
            <form className="care-filters" onSubmit={applyFilters}>
              <label>
                Animal
                <select name="animal_id" value={filters.animal_id} onChange={handleFilterChange}>
                  <option value="">All animals</option>
                  {animals.map((animal) => (
                    <option key={animal.animal_id} value={animal.animal_id}>
                      {animal.tag_number}{animal.name ? ` · ${animal.name}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                From date
                <input type="date" name="start_date" value={filters.start_date} onChange={handleFilterChange} max={filters.end_date || undefined} />
              </label>
              <label>
                To date
                <input type="date" name="end_date" value={filters.end_date} onChange={handleFilterChange} min={filters.start_date || undefined} />
              </label>
              {!isHealth && (
                <label>
                  Due status
                  <select name="status" value={filters.status} onChange={handleFilterChange}>
                    <option value="ALL">All statuses</option>
                    <option value="UPCOMING">Upcoming</option>
                    <option value="DUE">Due today</option>
                    <option value="OVERDUE">Overdue</option>
                  </select>
                </label>
              )}
              <div className="care-filter-actions">
                <button type="submit" className="herd-add-button">Apply filters</button>
                <button type="button" className="herd-refresh-button" onClick={resetFilters}>Clear</button>
              </div>
            </form>
          </section>

          <section className="care-panel care-records-panel">
            <div className="care-section-heading">
              <div>
                <h2>{isHealth ? "Clinical history" : "Vaccination register"}</h2>
                <p>{records.length} {isHealth ? "health visits" : "vaccinations"} in the selected period.</p>
              </div>
            </div>

            {loading ? (
              <div className="care-empty" role="status"><FiRefreshCw className="refresh-spinning" /><p>Loading animal-care records...</p></div>
            ) : records.length === 0 ? (
              <div className="care-empty">
                {isHealth ? <FiActivity /> : <FiShield />}
                <h3>No {isHealth ? "health visits" : "vaccinations"} found</h3>
                <p>Try different filters or record the first entry for this period.</p>
                {canManage && (
                  <button type="button" className="herd-add-button" onClick={() => setModal({ type: activeTab, record: null })}>
                    <FiPlus /> {isHealth ? "Record Health Visit" : "Record Vaccination"}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="care-table-wrap">
                  <table className="care-table">
                    <thead>
                      <tr>
                        <th>{isHealth ? "Visit date" : "Vaccination date"}</th>
                        <th>Animal</th>
                        {isHealth ? <><th>Diagnosis / symptoms</th><th>Treatment</th><th>Follow-up</th></> : <><th>Vaccine / batch</th><th>Next due</th></>}
                        <th>Recorded by</th>
                        {(canManage || canDelete) && <th>Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((record) => {
                        const id = isHealth ? record.health_record_id : record.vaccination_record_id;
                        return (
                          <tr key={id}>
                            <td>{formatDate(isHealth ? record.visit_date : record.vaccination_date)}</td>
                            <td><strong>{getRecordAnimalLabel(record)}</strong></td>
                            {isHealth ? (
                              <>
                                <td><strong>{record.diagnosis || "No diagnosis recorded"}</strong><small>{record.symptoms || "No symptoms recorded"}</small></td>
                                <td>{record.treatment || "—"}</td>
                                <td><DueBadge date={record.follow_up_date} /><small>{formatDate(record.follow_up_date, "")}</small></td>
                              </>
                            ) : (
                              <>
                                <td><strong>{record.vaccine_name}</strong><small>{record.batch_number ? `Batch ${record.batch_number}` : "No batch recorded"}</small></td>
                                <td><DueBadge date={record.next_due_date} emptyLabel="No next dose" /><small>{formatDate(record.next_due_date, "")}</small></td>
                              </>
                            )}
                            <td>{isHealth ? record.attended_by_name || "—" : record.administered_by_name || "—"}</td>
                            {(canManage || canDelete) && <td><RecordActions {...actionProps(record)} /></td>}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="care-mobile-list">
                  {records.map((record) => {
                    const id = isHealth ? record.health_record_id : record.vaccination_record_id;
                    return (
                      <article className="care-mobile-card" key={id}>
                        <div className="care-mobile-heading">
                          <div><span>{formatDate(isHealth ? record.visit_date : record.vaccination_date)}</span><h3>{getRecordAnimalLabel(record)}</h3></div>
                          <RecordActions {...actionProps(record)} />
                        </div>
                        {isHealth ? (
                          <dl>
                            <div><dt>Diagnosis</dt><dd>{record.diagnosis || "Not recorded"}</dd></div>
                            <div><dt>Symptoms</dt><dd>{record.symptoms || "Not recorded"}</dd></div>
                            <div><dt>Treatment</dt><dd>{record.treatment || "Not recorded"}</dd></div>
                            <div><dt>Follow-up</dt><dd><DueBadge date={record.follow_up_date} /> {formatDate(record.follow_up_date, "")}</dd></div>
                            <div><dt>Recorded by</dt><dd>{record.attended_by_name || "—"}</dd></div>
                          </dl>
                        ) : (
                          <dl>
                            <div><dt>Vaccine</dt><dd>{record.vaccine_name}</dd></div>
                            <div><dt>Batch</dt><dd>{record.batch_number || "Not recorded"}</dd></div>
                            <div><dt>Next due</dt><dd><DueBadge date={record.next_due_date} emptyLabel="No next dose" /> {formatDate(record.next_due_date, "")}</dd></div>
                            <div><dt>Recorded by</dt><dd>{record.administered_by_name || "—"}</dd></div>
                          </dl>
                        )}
                        {(record.notes) && <p className="care-record-notes">{record.notes}</p>}
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </div>
        <MobileNavigation />
      </main>

      {modal && (
        <HealthRecordModal
          type={modal.type}
          record={modal.record}
          animals={animals}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
