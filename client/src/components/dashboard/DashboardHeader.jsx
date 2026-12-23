import { useEffect, useState } from "react";
import { FiMenu, FiSearch, FiBell, FiChevronDown } from "react-icons/fi";
import { Link } from "react-router-dom";
import { getUnreadNotificationCount } from "../../services/notification.service";

export default function DashboardHeader({
  user,
  onMenuClick,
  title = "Dashboard Overview",
  subtitle = "Here's what's happening on your farm today.",
}) {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.user_id) {
      setUnreadCount(0);
      return undefined;
    }

    let active = true;

    const loadUnreadCount = async () => {
      try {
        const count = await getUnreadNotificationCount();
        if (active) setUnreadCount(Number(count) || 0);
      } catch {
        // Keep the last known count; the notifications page surfaces API errors.
      }
    };

    loadUnreadCount();
    const interval = window.setInterval(loadUnreadCount, 60000);
    window.addEventListener("focus", loadUnreadCount);
    window.addEventListener(
      "smart-shamba:notifications-changed",
      loadUnreadCount,
    );

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", loadUnreadCount);
      window.removeEventListener(
        "smart-shamba:notifications-changed",
        loadUnreadCount,
      );
    };
  }, [user?.user_id]);

  const initials = user?.full_name
    ? user.full_name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((name) => name[0].toUpperCase())
        .join("")
    : "U";

  return (
    <header className="dashboard-topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-button"
          onClick={onMenuClick}
          aria-label="Open navigation"
        >
          <FiMenu size={23} />
        </button>

        <div className="topbar-heading">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </div>

      <div className="topbar-right">
        <div className="topbar-search">
          <FiSearch size={18} />
          <input
            type="search"
            placeholder="Search anything..."
            aria-label="Search"
          />
          <kbd>⌘ K</kbd>
        </div>

        <Link
          to="/notifications"
          className="topbar-notification"
          aria-label={`Notifications${
            unreadCount > 0 ? `, ${unreadCount} unread` : ""
          }`}
        >
          <FiBell size={20} />
          {unreadCount > 0 && (
            <span className="notification-indicator">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>

        <div className="topbar-divider" />

        <div className="topbar-profile">
          <div className="profile-avatar">{initials}</div>

          <div className="profile-details">
            <strong>{user?.full_name || "Farm User"}</strong>
            <span>{user?.role?.replaceAll("_", " ") || "USER"}</span>
          </div>

          <FiChevronDown className="profile-chevron" size={17} />
        </div>
      </div>
    </header>
  );
}
