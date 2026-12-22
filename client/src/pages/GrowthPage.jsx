import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiAlertCircle,
  FiCheckCircle,
  FiEdit2,
  FiPlus,
  FiRefreshCw,
  FiTrendingUp,
  FiTrash2,
  FiTarget,
  FiUsers,
  FiX,
} from "react-icons/fi";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";
import GrowthRecordModal from "../components/animal-care/GrowthRecordModal";
import GrowthTargetModal from "../components/growth/GrowthTargetModal";
import { useAuth } from "../context/AuthContext";
import { getAnimals } from "../services/herd.service";
import {
  deleteGrowthRecord,
  getGrowthRecords,
  getGrowthTargets,
  deleteGrowthTarget,
} from "../services/animal-care.service";
import {
  CARE_DELETE_ROLES,
  CARE_MANAGER_ROLES,
  formatDate,
  formatNumber,
  getErrorMessage,
  getRecordAnimalLabel,
  toInputDate,
} from "../utils/animalCare";

const EMPTY_FILTERS = { animal_id: "", start_date: "", end_date: "" };

export default function GrowthPage() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [animals, setAnimals] = useState([]);
  const [records, setRecords] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [modalRecord, setModalRecord] = useState(undefined);
  const [showModal, setShowModal] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [targetData, setTargetData] = useState({ targets: [], achieved_count: 0, overdue_count: 0 });
  const [targetLoading, setTargetLoading] = useState(true);
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [showTargetModal, setShowTargetModal] = useState(false);

  const canManage = CARE_MANAGER_ROLES.includes(user?.role);
  const canDelete = CARE_DELETE_ROLES.includes(user?.role);

  useEffect(() => {
    let active = true;
    getAnimals()
      .then((data) => {
        if (active) setAnimals(data);
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError, "Unable to load animals."));
      });
    return () => {
      active = false;
    };
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRecords(await getGrowthRecords(appliedFilters));
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Unable to load growth records."));
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const loadTargets = useCallback(async () => {
    setTargetLoading(true);
    try {
      const data = await getGrowthTargets({
        animal_id: appliedFilters.animal_id,
      });
      setTargetData(data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Unable to load growth targets."));
    } finally {
      setTargetLoading(false);
    }
  }, [appliedFilters.animal_id]);

  useEffect(() => {
    loadTargets();
  }, [loadTargets]);

  const latestWeights = useMemo(() => {
    const byAnimal = new Map();
    records.forEach((record) => {
      if (
        record.weight_kg !== null &&
        record.weight_kg !== undefined &&
        !byAnimal.has(record.animal_id)
      ) {
        byAnimal.set(record.animal_id, record);
      }
    });
    return [...byAnimal.values()];
  }, [records]);

  const averageLatestWeight = latestWeights.length
    ? latestWeights.reduce((sum, record) => sum + Number(record.weight_kg), 0) /
      latestWeights.length
    : 0;

  const weightChanges = useMemo(() => {
    const changes = new Map();
    records.forEach((record, index) => {
      if (record.weight_kg === null || record.weight_kg === undefined) return;
      const older = records.slice(index + 1).find(
        (candidate) =>
          candidate.animal_id === record.animal_id &&
          candidate.weight_kg !== null &&
          candidate.weight_kg !== undefined,
      );
      if (older) {
        changes.set(
          record.growth_record_id,
          Number(record.weight_kg) - Number(older.weight_kg),
        );
      }
    });
    return changes;
  }, [records]);

  const chartData = useMemo(() => {
    if (appliedFilters.animal_id) {
      return [...records]
        .filter((record) => record.weight_kg !== null && record.weight_kg !== undefined)
        .sort((a, b) => toInputDate(a.measured_on).localeCompare(toInputDate(b.measured_on)))
        .map((record) => ({
          label: formatDate(record.measured_on),
          weight: Number(record.weight_kg),
        }));
    }

    return latestWeights.map((record) => ({
      label: record.tag_number || `Animal ${record.animal_id}`,
      weight: Number(record.weight_kg),
    }));
  }, [appliedFilters.animal_id, latestWeights, records]);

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

  const openCreate = () => {
    setModalRecord(null);
    setShowModal(true);
  };

  const openEdit = (record) => {
    setModalRecord(record);
    setShowModal(true);
  };

  const handleSaved = async (message) => {
    setShowModal(false);
    setSuccess(message);
    await Promise.all([loadRecords(), loadTargets()]);
  };

  const handleOpenTarget = (target = null) => {
    setSelectedTarget(target);
    setShowTargetModal(true);
  };

  const handleTargetSaved = async (message) => {
    setShowTargetModal(false);
    setSelectedTarget(null);
    setSuccess(message);
    await loadTargets();
  };

  const handleDeleteTarget = async (target) => {
    if (!window.confirm(`Delete the growth target for ${target.tag_number}?`)) return;
    try {
      setError("");
      setSuccess("");
      await deleteGrowthTarget(target.growth_target_id);
      setSuccess("Growth target deleted successfully.");
      await loadTargets();
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Unable to delete this growth target."));
    }
  };

  const handleDelete = async (record) => {
    if (
      !window.confirm(
        `Delete the measurement for ${getRecordAnimalLabel(record)} dated ${formatDate(record.measured_on)}? This action cannot be undone.`,
      )
    ) {
      return;
    }

    setBusyId(record.growth_record_id);
    setError("");
    setSuccess("");
    try {
      await deleteGrowthRecord(record.growth_record_id);
      setSuccess("Growth measurement deleted successfully.");
      await Promise.all([loadRecords(), loadTargets()]);
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Unable to delete this measurement."));
    } finally {
      setBusyId(null);
    }
  };

  const renderActions = (record) => {
    if (!canManage && !canDelete) return null;
    return (
      <div className="care-row-actions">
        {canManage && (
          <button type="button" className="care-icon-button" onClick={() => openEdit(record)} disabled={busyId === record.growth_record_id} aria-label="Edit growth measurement" title="Edit measurement">
            <FiEdit2 />
          </button>
        )}
        {canDelete && (
          <button type="button" className="care-icon-button danger" onClick={() => handleDelete(record)} disabled={busyId === record.growth_record_id} aria-label="Delete growth measurement" title="Delete measurement">
            <FiTrash2 />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="dashboard-layout">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} onLogout={logout} />
      <main className="dashboard-main">
        <DashboardHeader
          user={user}
          onMenuClick={() => setSidebarOpen(true)}
          title="Growth Monitoring"
          subtitle="Track weight and height changes across the herd."
        />
        <div className="dashboard-content care-content">
          <section className="care-page-heading">
            <div>
              <span className="care-eyebrow">HERD DEVELOPMENT</span>
              <h1>Growth Monitoring</h1>
              <p>Keep a dated measurement history and identify each animal’s development trend.</p>
            </div>
            <div className="care-heading-actions">
              <button type="button" className="herd-refresh-button" onClick={loadRecords} disabled={loading}>
                <FiRefreshCw className={loading ? "refresh-spinning" : ""} /> Refresh
              </button>
              {canManage && (
                <button type="button" className="herd-add-button" onClick={openCreate}>
                  <FiPlus /> Record Measurement
                </button>
              )}
            </div>
          </section>

          {error && (
            <div className="care-alert error" role="alert"><FiAlertCircle /><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error"><FiX /></button></div>
          )}
          {success && (
            <div className="care-alert success" role="status"><FiCheckCircle /><span>{success}</span><button type="button" onClick={() => setSuccess("")} aria-label="Dismiss message"><FiX /></button></div>
          )}

          <section className="care-summary-grid" aria-label="Growth summary">
            <article className="care-summary-item"><FiTrendingUp /><div><span>Measurements</span><strong>{records.length}</strong></div></article>
            <article className="care-summary-item"><FiUsers /><div><span>Animals measured</span><strong>{new Set(records.map((record) => record.animal_id)).size}</strong></div></article>
            <article className="care-summary-item"><FiTrendingUp /><div><span>Average latest weight</span><strong>{formatNumber(averageLatestWeight, " kg")}</strong></div></article>
            <article className="care-summary-item"><FiCheckCircle /><div><span>Animals with weight</span><strong>{latestWeights.length}</strong></div></article>
          </section>

          <section className="decision-panel" aria-labelledby="growth-targets-title">
            <div className="decision-panel-heading">
              <div>
                <h2 id="growth-targets-title"><FiTarget /> Growth targets</h2>
                <p>Compare each animal’s latest weight with the target set from its starting measurement.</p>
              </div>
              {canManage && (
                <button type="button" className="herd-add-button" onClick={() => handleOpenTarget()}>
                  <FiPlus /> Set Growth Target
                </button>
              )}
            </div>

            {targetLoading ? (
              <p className="decision-empty-state">Loading growth targets...</p>
            ) : targetData.targets?.length ? (
              <div className="growth-target-grid">
                {targetData.targets.map((target) => {
                  const comparison = target.comparison || {};
                  const status = comparison.status || "IN_PROGRESS";
                  return (
                    <article className="growth-target-card" key={target.growth_target_id}>
                      <div className="growth-target-header">
                        <div>
                          <h3>{target.animal_name || "Unnamed animal"}</h3>
                          <p>{target.tag_number}</p>
                        </div>
                        <span className={`decision-badge ${status.toLowerCase().replaceAll("_", "-")}`}>
                          {status.replaceAll("_", " ")}
                        </span>
                      </div>
                      <dl className="growth-target-details">
                        <div><dt>Starting weight</dt><dd>{formatNumber(target.starting_weight_kg, " kg")}</dd></div>
                        <div><dt>Current weight</dt><dd>{formatNumber(comparison.current_weight_kg, " kg")}</dd></div>
                        <div><dt>Target weight</dt><dd>{formatNumber(target.target_weight_kg, " kg")}</dd></div>
                        <div><dt>Remaining</dt><dd>{formatNumber(comparison.weight_remaining_kg, " kg")}</dd></div>
                        <div><dt>Target date</dt><dd>{formatDate(target.target_date)}</dd></div>
                        <div><dt>Required gain</dt><dd>{comparison.required_daily_gain_kg === null || comparison.required_daily_gain_kg === undefined ? "—" : `${formatNumber(comparison.required_daily_gain_kg)} kg/day`}</dd></div>
                      </dl>
                      <div className="growth-target-progress">
                        <div><span>Progress from starting weight</span><strong>{formatNumber(comparison.progress_percentage)}%</strong></div>
                        <div className="progress-track" role="progressbar" aria-label={`Growth progress for ${target.tag_number}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(comparison.progress_percentage || 0)}>
                          <div className={`progress-fill ${status.toLowerCase()}`} style={{ width: `${Number(comparison.progress_percentage || 0)}%` }} />
                        </div>
                      </div>
                      {target.notes && <p className="growth-target-notes">{target.notes}</p>}
                      {(canManage || canDelete) && (
                        <div className="decision-card-actions">
                          {canManage && <button type="button" className="care-icon-button" onClick={() => handleOpenTarget(target)} aria-label={`Edit growth target for ${target.tag_number}`} title="Edit target"><FiEdit2 /></button>}
                          {canDelete && <button type="button" className="care-icon-button danger" onClick={() => handleDeleteTarget(target)} aria-label={`Delete growth target for ${target.tag_number}`} title="Delete target"><FiTrash2 /></button>}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="decision-empty-state">No growth targets have been set for this selection.</p>
            )}
          </section>

          <section className="care-panel">
            <form className="care-filters" onSubmit={applyFilters}>
              <label>Animal
                <select name="animal_id" value={filters.animal_id} onChange={handleFilterChange}>
                  <option value="">All animals</option>
                  {animals.map((animal) => <option key={animal.animal_id} value={animal.animal_id}>{animal.tag_number}{animal.name ? ` · ${animal.name}` : ""}</option>)}
                </select>
              </label>
              <label>From date<input type="date" name="start_date" value={filters.start_date} onChange={handleFilterChange} max={filters.end_date || undefined} /></label>
              <label>To date<input type="date" name="end_date" value={filters.end_date} onChange={handleFilterChange} min={filters.start_date || undefined} /></label>
              <div className="care-filter-actions"><button type="submit" className="herd-add-button">Apply filters</button><button type="button" className="herd-refresh-button" onClick={resetFilters}>Clear</button></div>
            </form>
          </section>

          <section className="care-panel care-chart-panel">
            <div className="care-section-heading">
              <div><h2>{appliedFilters.animal_id ? "Weight trend" : "Latest recorded weights"}</h2><p>{appliedFilters.animal_id ? "Measurements shown from oldest to newest." : "Select one animal to see change over time."}</p></div>
            </div>
            {loading ? <div className="care-empty"><FiRefreshCw className="refresh-spinning" /><p>Preparing growth chart...</p></div> : chartData.length === 0 ? <div className="care-empty"><FiTrendingUp /><p>No weight measurements are available for this selection.</p></div> : (
              <div className="care-chart" aria-label="Growth weight chart">
                <ResponsiveContainer width="100%" height="100%">
                  {appliedFilters.animal_id ? (
                    <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis unit=" kg" /><Tooltip formatter={(value) => `${formatNumber(value)} kg`} /><Line type="monotone" dataKey="weight" name="Weight" stroke="#08752f" strokeWidth={3} dot={{ r: 4 }} />
                    </LineChart>
                  ) : (
                    <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis unit=" kg" /><Tooltip formatter={(value) => `${formatNumber(value)} kg`} /><Bar dataKey="weight" name="Latest weight" fill="#08752f" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="care-panel care-records-panel">
            <div className="care-section-heading"><div><h2>Measurement history</h2><p>{records.length} records in the selected period.</p></div></div>
            {loading ? <div className="care-empty"><FiRefreshCw className="refresh-spinning" /><p>Loading measurements...</p></div> : records.length === 0 ? (
              <div className="care-empty"><FiTrendingUp /><h3>No growth measurements found</h3><p>Try different filters or record the first measurement.</p>{canManage && <button type="button" className="herd-add-button" onClick={openCreate}><FiPlus /> Record Measurement</button>}</div>
            ) : (
              <>
                <div className="care-table-wrap"><table className="care-table"><thead><tr><th>Date</th><th>Animal</th><th>Weight</th><th>Change</th><th>Height</th><th>Notes</th>{(canManage || canDelete) && <th>Actions</th>}</tr></thead><tbody>
                  {records.map((record) => {
                    const change = weightChanges.get(record.growth_record_id);
                    return <tr key={record.growth_record_id}><td>{formatDate(record.measured_on)}</td><td><strong>{getRecordAnimalLabel(record)}</strong></td><td>{record.weight_kg === null || record.weight_kg === undefined ? "—" : formatNumber(record.weight_kg, " kg")}</td><td>{change === undefined ? "—" : <span className={`care-weight-change ${change >= 0 ? "positive" : "negative"}`}>{change > 0 ? "+" : ""}{formatNumber(change)} kg</span>}</td><td>{record.height_cm === null || record.height_cm === undefined ? "—" : formatNumber(record.height_cm, " cm")}</td><td>{record.notes || "—"}</td>{(canManage || canDelete) && <td>{renderActions(record)}</td>}</tr>;
                  })}
                </tbody></table></div>
                <div className="care-mobile-list">{records.map((record) => {
                  const change = weightChanges.get(record.growth_record_id);
                  return <article className="care-mobile-card" key={record.growth_record_id}><div className="care-mobile-heading"><div><span>{formatDate(record.measured_on)}</span><h3>{getRecordAnimalLabel(record)}</h3></div>{renderActions(record)}</div><dl><div><dt>Weight</dt><dd>{record.weight_kg === null || record.weight_kg === undefined ? "Not recorded" : formatNumber(record.weight_kg, " kg")}</dd></div><div><dt>Change</dt><dd>{change === undefined ? "No earlier weight" : `${change > 0 ? "+" : ""}${formatNumber(change)} kg`}</dd></div><div><dt>Height</dt><dd>{record.height_cm === null || record.height_cm === undefined ? "Not recorded" : formatNumber(record.height_cm, " cm")}</dd></div></dl>{record.notes && <p className="care-record-notes">{record.notes}</p>}</article>;
                })}</div>
              </>
            )}
          </section>
        </div>
        <MobileNavigation />
      </main>
      {showModal && <GrowthRecordModal record={modalRecord} animals={animals} onClose={() => setShowModal(false)} onSaved={handleSaved} />}
      {showTargetModal && (
        <GrowthTargetModal
          target={selectedTarget}
          animals={animals}
          onClose={() => {
            setShowTargetModal(false);
            setSelectedTarget(null);
          }}
          onSaved={handleTargetSaved}
        />
      )}
    </div>
  );
}
