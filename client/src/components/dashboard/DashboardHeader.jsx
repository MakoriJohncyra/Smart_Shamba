import {
  FiMenu,
  FiSearch,
  FiBell,
  FiChevronDown,
} from "react-icons/fi";
import { Link } from "react-router-dom";

export default function DashboardHeader({ user, onMenuClick }) {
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
                    <h1>Dashboard Overview</h1>
                    <p>Here's what's happening on your farm today.</p>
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
                    aria-label="Notifications"
                >
                    <FiBell size={20} />
                    <span className="notification-indicator" />
                </Link>

                <div className="topbar-divider" />

                <div className="topbar-profile">
                    <div className="profile-avatar">{initials}</div>

                    <div className="profile-details">
                        <strong>{user?.full_name || "Farm User"}</strong>
                        <span>
                            {user?.role?.replaceAll("_", " ") || "USER"}
                        </span>
                    </div>

                    <FiChevronDown className="profile-chevron" size={17} />
                </div>
            </div>
        </header>
    );
}
