
import { useCallback, useEffect, useState } from "react";
import {
  FiBell,
  FiCheck,
  FiCheckCircle,
  FiTrash2,
  FiRefreshCw,
  FiFilter,
  FiAlertCircle,
  FiX,
  FiChevronLeft,
  FiChevronRight,
  FiInbox,
  FiClock,
} from "react-icons/fi";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

import { useAuth } from "../context/AuthContext";

import {
  getNotifications,
  getNotificationStats,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
} from "../services/notification.service";

const PAGE_SIZE = 10;

const CHANNELS = {
  IN_APP: {
    label: "In-app",
    icon: FiBell,
  },
};

function getErrorMessage(error, fallback) {
  return (
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
}

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleString("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatDueDate(value) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Due date unavailable";

  return date.toLocaleDateString("en-KE", {
    dateStyle: "medium",
  });
}

function NotificationChannel({ channel }) {
  const config = CHANNELS[channel] || CHANNELS.IN_APP;
  const Icon = config.icon;

  return (
    <span className={`notifications-channel notifications-channel-${String(channel || "IN_APP").toLowerCase()}`}>
      <Icon size={14} />
      {config.label}
    </span>
  );
}

function NotificationCard({
  notification,
  onMarkRead,
  onDelete,
  busy,
}) {
  const isUnread = !notification.is_read;

  return (
    <article
      className={`notification-card ${isUnread ? "notification-card-unread" : ""}`}
    >
      <div className="notification-card-icon">
        {isUnread ? (
          <FiBell size={19} />
        ) : (
          <FiCheckCircle size={19} />
        )}
      </div>

      <div className="notification-card-body">
        <div className="notification-card-heading">
          <h3>{notification.title}</h3>

          <span
            className={`notification-status ${
              isUnread
                ? "notification-status-unread"
                : "notification-status-read"
            }`}
          >
            {isUnread ? "Unread" : "Read"}
          </span>
        </div>

        <p className="notification-message">
          {notification.message}
        </p>

        <div className="notification-card-meta">
          <NotificationChannel channel={notification.channel} />

          {notification.due_date && (
            <span className="notification-date notification-due-date">
              <FiClock size={13} />
              Due {formatDueDate(notification.due_date)}
            </span>
          )}

          <span className="notification-date">
            <FiClock size={13} />
            {formatDate(notification.created_at)}
          </span>
        </div>

        <div className="notification-card-actions">
          {isUnread && (
            <button
              type="button"
              className="notification-action-button notification-mark-button"
              onClick={() => onMarkRead(notification.notification_id)}
              disabled={busy}
            >
              <FiCheck size={15} />
              Mark as read
            </button>
          )}

          <button
            type="button"
            className="notification-action-button notification-delete-button"
            onClick={() => onDelete(notification)}
            disabled={busy}
          >
            <FiTrash2 size={15} />
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}

export default function NotificationsPage() {
  const { user, logout } = useAuth();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [stats, setStats] = useState({
    total_count: 0,
    unread_count: 0,
    read_count: 0,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: PAGE_SIZE,
    total_pages: 1,
  });

  const [filters, setFilters] = useState({
    is_read: "",
  });

  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadNotifications = useCallback(
    async (showRefresh = false) => {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const [notificationResponse, statsResponse] =
          await Promise.all([
            getNotifications({
              page,
              limit: PAGE_SIZE,
              is_read: filters.is_read,
            }),
            getNotificationStats(),
          ]);

        setNotifications(
          notificationResponse.notifications || [],
        );

        setPagination(
          notificationResponse.pagination || {
            total: 0,
            page: 1,
            limit: PAGE_SIZE,
            total_pages: 1,
          },
        );

        setStats({
          total_count: Number(statsResponse.total_count) || 0,
          unread_count: Number(statsResponse.unread_count) || 0,
          read_count: Number(statsResponse.read_count) || 0,
        });
      } catch (requestError) {
        setError(
          getErrorMessage(
            requestError,
            "Unable to load notifications. Please try again.",
          ),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, filters],
  );

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleFilterChange = (event) => {
    const { name, value } = event.target;

    setFilters((current) => ({
      ...current,
      [name]: value,
    }));

    setPage(1);
  };

  const clearFilters = () => {
    setFilters({
      is_read: "",
    });
    setPage(1);
  };

  const handleMarkRead = async (id) => {
    setBusyId(id);
    setError("");
    setSuccess("");

    try {
      await markNotificationAsRead(id);
      window.dispatchEvent(new Event("smart-shamba:notifications-changed"));

      setSuccess("Notification marked as read.");
      await loadNotifications(true);
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          "Unable to mark notification as read.",
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;

    setMarkingAll(true);
    setError("");
    setSuccess("");

    try {
      await markAllNotificationsAsRead();
      window.dispatchEvent(new Event("smart-shamba:notifications-changed"));

      setSuccess("All your notifications have been marked as read.");
      await loadNotifications(true);
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          "Unable to mark all notifications as read.",
        ),
      );
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (notification) => {
    const confirmed = window.confirm(
      `Delete the notification "${notification.title}"? This action cannot be undone.`,
    );

    if (!confirmed) return;

    const id = notification.notification_id;

    setBusyId(id);
    setError("");
    setSuccess("");

    try {
      await deleteNotification(id);
      window.dispatchEvent(new Event("smart-shamba:notifications-changed"));

      setSuccess("Notification deleted successfully.");

      // If the current page only had one item, move back
      // to the previous page after deleting it.
      if (notifications.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        await loadNotifications(true);
      }
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          "Unable to delete notification.",
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(
    1,
    Number(pagination.total_pages) || 1,
  );

  const totalNotifications = Number(pagination.total) || 0;
  const totalCount = stats.total_count;
  const unreadCount = stats.unread_count;
  const readCount = stats.read_count;

  return (
    <div className="dashboard-layout notifications-page">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={logout}
      />

      <main className="dashboard-main">
        <DashboardHeader
          user={user}
          onMenuClick={() => setSidebarOpen(true)}
          title="Notifications"
          subtitle="Stay updated with important farm activities and alerts."
        />

        <div className="notifications-content">
          <div className="notifications-page-heading">
            <div>
              <span className="notifications-eyebrow">
                COMMUNICATION CENTRE
              </span>
              <h1>Notifications</h1>
              <p>
                View and manage notifications related to your farm.
              </p>
            </div>

            <div className="notifications-heading-actions">
              <button
                type="button"
                className="notifications-secondary-button"
                onClick={() => loadNotifications(true)}
                disabled={refreshing || loading}
              >
                <FiRefreshCw
                  className={refreshing ? "notifications-spin" : ""}
                  size={16}
                />
                Refresh
              </button>

              <button
                type="button"
                className="notifications-primary-button"
                onClick={handleMarkAllRead}
                disabled={unreadCount === 0 || markingAll}
              >
                <FiCheckCircle size={16} />
                {markingAll ? "Updating..." : "Mark all as read"}
              </button>
            </div>
          </div>

          {error && (
            <div className="notifications-alert notifications-alert-error">
              <FiAlertCircle size={18} />
              <span>{error}</span>

              <button
                type="button"
                onClick={() => setError("")}
                aria-label="Dismiss error"
              >
                <FiX size={17} />
              </button>
            </div>
          )}

          {success && (
            <div className="notifications-alert notifications-alert-success">
              <FiCheckCircle size={18} />
              <span>{success}</span>

              <button
                type="button"
                onClick={() => setSuccess("")}
                aria-label="Dismiss message"
              >
                <FiX size={17} />
              </button>
            </div>
          )}

          <section className="notifications-stats-grid">
            <div className="notifications-stat-card">
              <div className="notifications-stat-icon notifications-stat-icon-total">
                <FiInbox size={21} />
              </div>
              <div>
                <span>Total notifications</span>
                <strong>{totalCount}</strong>
                <small>Notifications in your account</small>
              </div>
            </div>

            <div className="notifications-stat-card">
              <div className="notifications-stat-icon notifications-stat-icon-unread">
                <FiBell size={21} />
              </div>
              <div>
                <span>Unread notifications</span>
                <strong>{unreadCount}</strong>
                <small>Require your attention</small>
              </div>
            </div>

            <div className="notifications-stat-card">
              <div className="notifications-stat-icon notifications-stat-icon-read">
                <FiCheckCircle size={21} />
              </div>
              <div>
                <span>Read notifications</span>
                <strong>{readCount}</strong>
                <small>Already viewed</small>
              </div>
            </div>
          </section>

          <section className="notifications-panel">
            <div className="notifications-section-heading">
              <div>
                <h2>
                  <FiFilter size={18} />
                  Notification history
                </h2>
                <p>
                  Filter your in-app notifications by read status.
                </p>
              </div>

              <button
                type="button"
                className="notifications-clear-button"
                onClick={clearFilters}
                disabled={!filters.is_read}
              >
                Clear filters
              </button>
            </div>

            <div className="notifications-filters">
              <div className="notifications-field">
                <label htmlFor="notification-status-filter">
                  Read status
                </label>
                <select
                  id="notification-status-filter"
                  name="is_read"
                  value={filters.is_read}
                  onChange={handleFilterChange}
                >
                  <option value="">All notifications</option>
                  <option value="false">Unread only</option>
                  <option value="true">Read only</option>
                </select>
              </div>

            </div>

            <div className="notifications-list-heading">
              <h3>Your notifications</h3>
              <span>
                {totalNotifications}{" "}
                {totalNotifications === 1 ? "record" : "records"}
              </span>
            </div>

            {loading ? (
              <div className="notifications-state">
                <div className="notifications-loader" />
                <p>Loading notifications...</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="notifications-state notifications-empty">
                <div className="notifications-empty-icon">
                  <FiInbox size={30} />
                </div>
                <h3>No notifications found</h3>
                <p>
                  {filters.is_read
                    ? "Try changing your filters to see more notifications."
                    : "You are all caught up. New notifications will appear here."}
                </p>
                {(filters.is_read) && (
                  <button
                    type="button"
                    className="notifications-secondary-button"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="notifications-list">
                {notifications.map((notification) => (
                  <NotificationCard
                    key={notification.notification_id}
                    notification={notification}
                    onMarkRead={handleMarkRead}
                    onDelete={handleDelete}
                    busy={
                      busyId === notification.notification_id ||
                      markingAll
                    }
                  />
                ))}
              </div>
            )}

            {!loading && notifications.length > 0 && (
              <div className="notifications-pagination">
                <span>
                  Page {page} of {totalPages}
                </span>

                <div>
                  <button
                    type="button"
                    className="notifications-page-button"
                    onClick={() =>
                      setPage((current) => Math.max(1, current - 1))
                    }
                    disabled={page <= 1}
                    aria-label="Previous page"
                  >
                    <FiChevronLeft size={17} />
                    Previous
                  </button>

                  <button
                    type="button"
                    className="notifications-page-button"
                    onClick={() =>
                      setPage((current) =>
                        Math.min(totalPages, current + 1),
                      )
                    }
                    disabled={page >= totalPages}
                    aria-label="Next page"
                  >
                    Next
                    <FiChevronRight size={17} />
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        <MobileNavigation />
      </main>
    </div>
  );
}
