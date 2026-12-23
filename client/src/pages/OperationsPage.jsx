import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FiActivity,
  FiDroplet,
  FiPackage,
  FiRefreshCw,
  FiClock,
  FiArrowRight,
  FiClipboard,
  FiCheckCircle,
} from "react-icons/fi";

import { useAuth } from "../context/AuthContext";
import { hasPermission, PERMISSIONS } from "../utils/permissions";
import { getMilkRecords } from "../services/milk.service";
import { getFeedRecords } from "../services/feed.service";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

function getLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-KE", {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatDate(dateString) {
  if (!dateString) return "Date unavailable";

  const date = new Date(`${String(dateString).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatTime(dateString) {
  if (!dateString) return "";

  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-KE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function OperationsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [milkRecords, setMilkRecords] = useState([]);
  const [feedRecords, setFeedRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const today = getLocalDate();
  const canRecordMilk = hasPermission(user, PERMISSIONS.RECORD_MILK);
  const canRecordFeed = hasPermission(user, PERMISSIONS.RECORD_FEED);
  const canManageHerd = hasPermission(user, PERMISSIONS.UPDATE_ANIMAL);

  const loadOperations = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const filters = {
        start_date: today,
        end_date: today,
      };

      const [milk, feed] = await Promise.all([
        getMilkRecords(filters),
        getFeedRecords(filters),
      ]);

      setMilkRecords(Array.isArray(milk) ? milk : []);
      setFeedRecords(Array.isArray(feed) ? feed : []);
    } catch (err) {
      console.error("Daily Operations loading failed:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load today's farm activities. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    loadOperations();
  }, [loadOperations]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  const totalMilk = useMemo(
    () =>
      milkRecords.reduce(
        (total, record) => total + Number(record.quantity_litres || 0),
        0
      ),
    [milkRecords]
  );

  const totalFeedRecords = feedRecords.length;

  const animalsFed = useMemo(() => {
    const animalIds = new Set(
      feedRecords
        .filter((record) => record.animal_id)
        .map((record) => String(record.animal_id))
    );

    return animalIds.size;
  }, [feedRecords]);

  const feedQuantities = useMemo(() => {
    const grouped = {};

    feedRecords.forEach((record) => {
      const unit = record.unit || "Other";
      grouped[unit] =
        (grouped[unit] || 0) + Number(record.quantity || 0);
    });

    return Object.entries(grouped);
  }, [feedRecords]);

  const activities = useMemo(() => {
    const milkActivities = milkRecords.map((record) => ({
      id: `milk-${record.milk_record_id}`,
      type: "milk",
      title: "Milk production recorded",
      animal: record.tag_number || record.animal_name || "Unknown animal",
      detail: `${formatNumber(record.quantity_litres)} litres${
        record.session ? ` · ${record.session.toLowerCase()}` : ""
      }`,
      date: record.record_date,
      time: "",
      sortDate: record.record_date
        ? new Date(`${String(record.record_date).slice(0, 10)}T00:00:00`)
        : new Date(0),
    }));

    const feedActivities = feedRecords.map((record) => ({
      id: `feed-${record.feed_record_id}`,
      type: "feed",
      title: "Feed activity recorded",
      animal:
        record.tag_number ||
        record.animal_name ||
        "Farm-wide feeding",
      detail: `${record.feed_type || "Feed"} · ${formatNumber(
        record.quantity
      )} ${record.unit || ""}`.trim(),
      date: record.recorded_at,
      time: formatTime(record.recorded_at),
      sortDate: record.recorded_at
        ? new Date(record.recorded_at)
        : new Date(0),
    }));

    return [...milkActivities, ...feedActivities].sort(
      (a, b) => b.sortDate - a.sortDate
    );
  }, [milkRecords, feedRecords]);

  const formattedToday = new Intl.DateTimeFormat("en-KE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${today}T00:00:00`));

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
          title="Daily Operations"
          subtitle="Monitor your farm's daily activities."
        />

        <div className="dashboard-content operations-content">
          <section className="operations-welcome">
            <div>
              <span className="welcome-label">FARM ACTIVITY CENTER</span>
              <h2>Today's Operations</h2>
              <p>
                Keep track of milk production and feeding activities across
                your farm.
              </p>

              <div className="operations-date">
                <FiClock size={16} />
                <span>{formattedToday}</span>
              </div>
            </div>

            <button
              type="button"
              className="dashboard-refresh-button"
              onClick={loadOperations}
              disabled={loading}
            >
              <FiRefreshCw
                className={loading ? "refresh-spinning" : ""}
              />
              Refresh
            </button>
          </section>

          {loading ? (
            <div className="dashboard-state">
              <div className="dashboard-loader" />
              <p>Loading today's operations...</p>
            </div>
          ) : error ? (
            <div className="dashboard-error">
              <p>{error}</p>
              <button type="button" onClick={loadOperations}>
                Try Again
              </button>
            </div>
          ) : (
            <>
              <section className="operations-stats-grid">
                <article className="operations-stat-card">
                  <div className="operations-stat-icon milk">
                    <FiDroplet size={23} />
                  </div>
                  <div>
                    <p>Milk Produced</p>
                    <h3>{formatNumber(totalMilk)} L</h3>
                    <span>{milkRecords.length} production records today</span>
                  </div>
                </article>

                <article className="operations-stat-card">
                  <div className="operations-stat-icon feed">
                    <FiPackage size={23} />
                  </div>
                  <div>
                    <p>Feed Records</p>
                    <h3>{formatNumber(totalFeedRecords)}</h3>
                    <span>Feeding activities recorded today</span>
                  </div>
                </article>

                <article className="operations-stat-card">
                  <div className="operations-stat-icon animals">
                    <FiActivity size={23} />
                  </div>
                  <div>
                    <p>Animals Fed</p>
                    <h3>{formatNumber(animalsFed)}</h3>
                    <span>Individual animals with feed records</span>
                  </div>
                </article>

                <article className="operations-stat-card">
                  <div className="operations-stat-icon activities">
                    <FiClipboard size={23} />
                  </div>
                  <div>
                    <p>Total Activities</p>
                    <h3>{formatNumber(activities.length)}</h3>
                    <span>Milk and feed records combined</span>
                  </div>
                </article>
              </section>

              <section className="operations-main-grid">
                <article className="operations-panel">
                  <div className="operations-panel-header">
                    <div>
                      <h3>Quick Actions</h3>
                      <p>Access common farm activities</p>
                    </div>
                    <FiActivity size={21} />
                  </div>

                  <div className="operations-action-list">
                    <Link to="/milk" className="operations-action-card">
                      <div className="operations-action-icon milk">
                        <FiDroplet size={21} />
                      </div>
                      <div>
                        <strong>{canRecordMilk ? "Record Milk Production" : "View Milk Production"}</strong>
                        <span>{canRecordMilk
                          ? "Record daily milk collection"
                          : "Review daily milk collection"}</span>
                      </div>
                      <FiArrowRight size={19} />
                    </Link>

                    <Link to="/feed" className="operations-action-card">
                      <div className="operations-action-icon feed">
                        <FiPackage size={21} />
                      </div>
                      <div>
                        <strong>{canRecordFeed ? "Record Feed Activity" : "View Feed Activity"}</strong>
                        <span>{canRecordFeed
                          ? "Record animal or farm-wide feeding"
                          : "Review animal or farm-wide feeding"}</span>
                      </div>
                      <FiArrowRight size={19} />
                    </Link>

                    <Link to="/herd" className="operations-action-card">
                      <div className="operations-action-icon animals">
                        <FiActivity size={21} />
                      </div>
                      <div>
                        <strong>View Livestock</strong>
                        <span>{canManageHerd
                          ? "View and manage farm animals"
                          : "View animal records and history"}</span>
                      </div>
                      <FiArrowRight size={19} />
                    </Link>
                  </div>
                </article>

                <article className="operations-panel">
                  <div className="operations-panel-header">
                    <div>
                      <h3>Today's Feed Summary</h3>
                      <p>Recorded feed quantities by unit</p>
                    </div>
                    <FiPackage size={21} />
                  </div>

                  {feedQuantities.length > 0 ? (
                    <div className="operations-feed-summary">
                      {feedQuantities.map(([unit, quantity]) => (
                        <div className="operations-feed-row" key={unit}>
                          <span>{unit}</span>
                          <strong>
                            {formatNumber(quantity)} {unit}
                          </strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="operations-empty-small">
                      <FiPackage size={25} />
                      <p>No feed quantities recorded today.</p>
                    </div>
                  )}

                  <Link to="/feed" className="operations-text-link">
                    View feed records <FiArrowRight size={16} />
                  </Link>
                </article>
              </section>

              <section className="operations-panel operations-activity-panel">
                <div className="operations-panel-header">
                  <div>
                    <h3>Today's Activity Log</h3>
                    <p>
                      A combined view of recorded milk and feed activities
                    </p>
                  </div>
                  <FiCheckCircle size={21} />
                </div>

                {activities.length > 0 ? (
                  <div className="operations-activity-list">
                    {activities.map((activity) => (
                      <div
                        className="operations-activity-item"
                        key={activity.id}
                      >
                        <div
                          className={`operations-activity-icon ${activity.type}`}
                        >
                          {activity.type === "milk" ? (
                            <FiDroplet size={19} />
                          ) : (
                            <FiPackage size={19} />
                          )}
                        </div>

                        <div className="operations-activity-details">
                          <strong>{activity.title}</strong>
                          <span>{activity.animal}</span>
                          <small>{activity.detail}</small>
                        </div>

                        <div className="operations-activity-meta">
                          <span>
                            {activity.time || formatDate(activity.date)}
                          </span>
                          <small>
                            {activity.type === "milk" ? "Milk" : "Feed"}
                          </small>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="operations-empty-state">
                    <div>
                      <FiClipboard size={30} />
                    </div>
                    <h4>No activities recorded yet</h4>
                    <p>
                      Milk and feed records entered today will appear here.
                    </p>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      <MobileNavigation />
    </div>
  );
}