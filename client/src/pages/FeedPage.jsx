
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiPlus,
  FiSearch,
  FiFilter,
  FiRefreshCw,
  FiPackage,
  FiUsers,
  FiDollarSign,
  FiClipboard,
  FiEdit2,
  FiTrash2,
  FiCalendar,
  FiAlertCircle,
} from "react-icons/fi";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";
import RecordFeedModal from "../components/feed/RecordFeedModal";

import { useAuth } from "../context/AuthContext";
import { getAnimals } from "../services/herd.service";
import {
  getFeedRecords,
  getFeedSummary,
  deleteFeedRecord,
} from "../services/feed.service";
import { getFarms } from "../services/farm.service";

const canManageFeed = (role) =>
  ["ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"].includes(role);

const canDeleteFeed = (role) =>
  ["ADMINISTRATOR", "FARM_OWNER"].includes(role);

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

const formatQuantity = (value) => {
  const number = Number(value || 0);

  return new Intl.NumberFormat("en-KE", {
    maximumFractionDigits: 2,
  }).format(number);
};

const formatCurrency = (value) => {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
};

const getAnimalName = (record) => {
  if (!record.animal_id) return "Farm-wide";

  return (
    record.animal_name ||
    record.tag_number ||
    "Animal not available"
  );
};

export default function FeedPage() {
  const { user, logout } = useAuth();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [animals, setAnimals] = useState([]);
  const [farms, setFarms] = useState([]);
  const [records, setRecords] = useState([]);

  const [summary, setSummary] = useState({
    total_records: 0,
    total_cost: 0,
    animals_fed: 0,
    farm_wide_records: 0,
  });

  const [consumptionByUnit, setConsumptionByUnit] = useState([]);
  const [consumptionByFeedType, setConsumptionByFeedType] = useState([]);

  const initialFilters = useMemo(() => getInitialFilters(), []);
  const [filters, setFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);

  const [search, setSearch] = useState("");
  const [animalFilter, setAnimalFilter] = useState("");
  const [unitFilter, setUnitFilter] = useState("");
  const [feedTypeFilter, setFeedTypeFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const isAdmin = user?.role === "ADMINISTRATOR";
  const canManage = canManageFeed(user?.role);
  const canDelete = canDeleteFeed(user?.role);

  const loadFeedData = useCallback(
    async (dateFilters = appliedFilters, showLoader = true) => {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      try {
        const requests = [
          getAnimals(),
          getFeedRecords(dateFilters),
          getFeedSummary(dateFilters),
        ];

        if (isAdmin) {
          requests.push(getFarms());
        }

        const results = await Promise.all(requests);

        const [animalData, recordData, summaryData, farmData = []] =
          results;

        setAnimals(Array.isArray(animalData) ? animalData : []);
        setRecords(Array.isArray(recordData) ? recordData : []);

        setSummary(
          summaryData?.summary || {
            total_records: 0,
            total_cost: 0,
            animals_fed: 0,
            farm_wide_records: 0,
          }
        );

        setConsumptionByUnit(
          Array.isArray(summaryData?.consumption_by_unit)
            ? summaryData.consumption_by_unit
            : []
        );

        setConsumptionByFeedType(
          Array.isArray(summaryData?.consumption_by_feed_type)
            ? summaryData.consumption_by_feed_type
            : []
        );

        setFarms(Array.isArray(farmData) ? farmData : []);
      } catch (err) {
        console.error("Failed to load feeding data:", err);

        setError(
          err.response?.data?.message ||
            "Unable to load feeding records. Please try again."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [appliedFilters, isAdmin]
  );

  useEffect(() => {
  loadFeedData(appliedFilters);
}, [appliedFilters, loadFeedData]);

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
    setUnitFilter("");
    setFeedTypeFilter("");
    setError("");
  };

  const handleRefresh = () => {
    loadFeedData(appliedFilters, false);
  };

  const handleOpenCreate = () => {
    setSelectedRecord(null);
    setShowModal(true);
  };

  const handleOpenEdit = (record) => {
    setSelectedRecord(record);
    setShowModal(true);
  };

  const handleFeedSaved = () => {
    setShowModal(false);
    setSelectedRecord(null);
    loadFeedData(appliedFilters);
  };

  const handleDelete = async (record) => {
    const confirmed = window.confirm(
      `Delete the ${record.feed_type} feed record? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await deleteFeedRecord(record.feed_record_id);
      await loadFeedData(appliedFilters);
    } catch (err) {
      console.error("Failed to delete feed record:", err);

      setError(
        err.response?.data?.message ||
          "Unable to delete this feed record."
      );
    }
  };

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  const availableUnits = useMemo(() => {
    return [
      ...new Set(
        records
          .map((record) => record.unit)
          .filter(Boolean)
      ),
    ].sort();
  }, [records]);

  const availableFeedTypes = useMemo(() => {
    return [
      ...new Set(
        records
          .map((record) => record.feed_type)
          .filter(Boolean)
      ),
    ].sort();
  }, [records]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return records.filter((record) => {
      const matchesSearch =
        !query ||
        [
          record.feed_type,
          record.unit,
          record.tag_number,
          record.animal_name,
          record.recorded_by_name,
          record.farm_name,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(query)
          );

      const matchesAnimal =
        !animalFilter ||
        (animalFilter === "farm-wide"
          ? !record.animal_id
          : String(record.animal_id) === animalFilter);

      const matchesUnit =
        !unitFilter || record.unit === unitFilter;

      const matchesFeedType =
        !feedTypeFilter || record.feed_type === feedTypeFilter;

      return (
        matchesSearch &&
        matchesAnimal &&
        matchesUnit &&
        matchesFeedType
      );
    });
  }, [
    records,
    search,
    animalFilter,
    unitFilter,
    feedTypeFilter,
  ]);

  return (
    <div className="dashboard-layout">
      <Sidebar
        isOpen={sidebarOpen}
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
              <h1>Feeding Management</h1>
              <p>
                Monitor feed distribution, consumption and feeding
                costs across your farm.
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
                  Record Feed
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
                <span>Total Feed Records</span>
                <strong>
                  {formatQuantity(summary.total_records)}
                </strong>
                <small>Records in selected period</small>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiUsers />
              </div>
              <div>
                <span>Animals Fed</span>
                <strong>
                  {formatQuantity(summary.animals_fed)}
                </strong>
                <small>Unique animals recorded</small>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiDollarSign />
              </div>
              <div>
                <span>Total Feed Cost</span>
                <strong>
                  {formatCurrency(summary.total_cost)}
                </strong>
                <small>Recorded feeding expenditure</small>
              </div>
            </div>

            <div className="milk-summary-card">
              <div className="milk-summary-icon">
                <FiPackage />
              </div>
              <div>
                <span>Farm-wide Records</span>
                <strong>
                  {formatQuantity(summary.farm_wide_records)}
                </strong>
                <small>Not assigned to an individual animal</small>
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
                <p>Choose the period used for feed summaries.</p>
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
                  <h2>Consumption by Unit</h2>
                  <p>
                    Quantities are grouped by their measurement unit.
                  </p>
                </div>
              </div>

              {loading ? (
                <p className="feed-empty-state">
                  Loading consumption summary...
                </p>
              ) : consumptionByUnit.length === 0 ? (
                <p className="feed-empty-state">
                  No feed consumption recorded for this period.
                </p>
              ) : (
                <div className="feed-breakdown-list">
                  {consumptionByUnit.map((item) => (
                    <div
                      className="feed-breakdown-item"
                      key={item.unit}
                    >
                      <div>
                        <strong>{item.unit}</strong>
                        <small>
                          {formatQuantity(item.total_records)} records
                        </small>
                      </div>
                      <strong>
                        {formatQuantity(item.total_quantity)}{" "}
                        {item.unit}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="milk-records-panel feed-breakdown-panel">
              <div className="milk-section-heading">
                <div>
                  <h2>Consumption by Feed Type</h2>
                  <p>
                    Feed quantities and costs, grouped by type and unit.
                  </p>
                </div>
              </div>

              {loading ? (
                <p className="feed-empty-state">
                  Loading feed types...
                </p>
              ) : consumptionByFeedType.length === 0 ? (
                <p className="feed-empty-state">
                  No feed types recorded for this period.
                </p>
              ) : (
                <div className="feed-breakdown-list">
                  {consumptionByFeedType.map((item, index) => (
                    <div
                      className="feed-breakdown-item feed-type-item"
                      key={`${item.feed_type}-${item.unit}-${index}`}
                    >
                      <div>
                        <strong>{item.feed_type}</strong>
                        <small>
                          {formatQuantity(item.total_records)} records
                          {" · "}
                          {formatCurrency(item.total_cost)}
                        </small>
                      </div>
                      <strong>
                        {formatQuantity(item.total_quantity)}{" "}
                        {item.unit}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="milk-records-panel">
            <div className="milk-section-heading">
              <div>
                <h2>Feed Records</h2>
                <p>
                  Review and manage recorded feed distribution.
                </p>
              </div>

              <span className="milk-record-count">
                {filteredRecords.length} records
              </span>
            </div>

            <div className="milk-toolbar">
              <div className="milk-search-box">
                <FiSearch />
                <input
                  type="search"
                  placeholder="Search feed, animal or staff..."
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
                    <option value="farm-wide">Farm-wide</option>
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
                    value={feedTypeFilter}
                    onChange={(event) =>
                      setFeedTypeFilter(event.target.value)
                    }
                  >
                    <option value="">All feed types</option>
                    {availableFeedTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <select
                    value={unitFilter}
                    onChange={(event) =>
                      setUnitFilter(event.target.value)
                    }
                  >
                    <option value="">All units</option>
                    {availableUnits.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {loading ? (
              <div className="feed-empty-state">
                Loading feed records...
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="feed-empty-state">
                <FiPackage />
                <strong>No feed records found</strong>
                <span>
                  Try changing your filters or record feed for your farm.
                </span>
              </div>
            ) : (
              <div className="milk-table-wrapper">
                <table className="milk-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Feed Type</th>
                      <th>Animal / Allocation</th>
                      <th>Quantity</th>
                      <th>Cost</th>
                      <th>Recorded By</th>
                      {isAdmin && <th>Farm</th>}
                      {(canManage || canDelete) && <th>Actions</th>}
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRecords.map((record) => (
                      <tr key={record.feed_record_id}>
                        <td>{formatDate(record.recorded_at)}</td>
                        <td>
                          <span className="feed-type-name">
                            {record.feed_type}
                          </span>
                        </td>
                        <td>
                          <div className="feed-animal-cell">
                            <strong>{getAnimalName(record)}</strong>
                            {record.animal_id && record.tag_number && (
                              <small>{record.tag_number}</small>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="milk-quantity">
                            {formatQuantity(record.quantity)}{" "}
                            {record.unit}
                          </span>
                        </td>
                        <td>
                          {record.cost === null ||
                          record.cost === undefined
                            ? "—"
                            : formatCurrency(record.cost)}
                        </td>
                        <td>
                          {record.recorded_by_name || "—"}
                        </td>
                        {isAdmin && (
                          <td>{record.farm_name || "—"}</td>
                        )}
                        {(canManage || canDelete) && (
                          <td>
                            <div className="milk-row-actions">
                              {canManage && (
                                <button
                                  type="button"
                                  className="milk-edit-button"
                                  title="Edit feed record"
                                  onClick={() =>
                                    handleOpenEdit(record)
                                  }
                                >
                                  <FiEdit2 />
                                </button>
                              )}

                              {canDelete && (
                                <button
                                  type="button"
                                  className="milk-delete-button"
                                  title="Delete feed record"
                                  onClick={() =>
                                    handleDelete(record)
                                  }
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
        <RecordFeedModal
          onClose={() => {
            setShowModal(false);
            setSelectedRecord(null);
          }}
          onFeedSaved={handleFeedSaved}
          animals={animals}
          farms={farms}
          user={user}
          record={selectedRecord}
        />
      )}
    </div>
  );
}
