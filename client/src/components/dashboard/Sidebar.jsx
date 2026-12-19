import { NavLink } from "react-router-dom";
import {
  FiHome,
  FiUsers,
  FiActivity,
  FiDroplet,
  FiDollarSign,
  FiShoppingBag,
  FiUserCheck,
  FiBarChart2,
  FiBell,
  FiSettings,
  FiHelpCircle,
  FiLogOut,
  FiX,
  FiSun,
} from "react-icons/fi";

const navigation = [
  {
    title: "MAIN MENU",
    items: [
      { name: "Dashboard", path: "/dashboard", icon: FiHome },
      { name: "Herd Management", path: "/herd", icon: FiUsers },
      { name: "Daily Operations", path: "/operations", icon: FiActivity },
      { name: "Milk Production", path: "/milk", icon: FiDroplet },
    ],
  },
  {
    title: "MANAGEMENT",
    items: [
      { name: "Sales & Expenses", path: "/finances", icon: FiDollarSign },
      { name: "Sales Records", path: "/sales", icon: FiShoppingBag },
      { name: "Staff & Roles", path: "/staff", icon: FiUserCheck },
      { name: "Reports & Analytics", path: "/reports", icon: FiBarChart2 },
    ],
  },
];

export default function Sidebar({ open, onClose, onLogout }) {
    return (
        <>
            {open && (
                <div
                    className="sidebar-overlay"
                    onClick={onClose}
                />
            )}

            <aside className={`dashboard-sidebar ${open ? "sidebar-open" : ""}`}>
                <div className="sidebar-brand">
                    <div className="sidebar-brand-icon">
                        <FiSun size={25} />
                    </div>

                    <div className="sidebar-brand-text">
                        <h2>Smart Shamba</h2>
                        <span>FARM MANAGEMENT</span>
                    </div>

                    <button
                        className="sidebar-close"
                        onClick={onClose}
                        aria-label="Close navigation"
                    >
                        <FiX size={21} />
                    </button>
                </div>

                <div className="sidebar-farm">
                    <div className="farm-avatar">
                        <FiSun size={21} />
                    </div>

                    <div>
                        <strong>My Farm</strong>
                        <span>Farm workspace</span>
                    </div>
                </div>

                <nav className="sidebar-navigation">
                    {navigation.map((group) => (
                        <div className="sidebar-nav-group" key={group.title}>
                            <p className="sidebar-group-title">{group.title}</p>

                            {group.items.map((item) => {
                                const Icon = item.icon;

                                return (
                                    <NavLink
                                        key={item.path}
                                        to={item.path}
                                        end={item.path === "/dashboard"}
                                        className={({ isActive }) =>
                                            `sidebar-nav-link ${isActive ? "active" : ""}`
                                        }
                                        onClick={onClose}
                                    >
                                        <Icon size={19} />
                                        <span>{item.name}</span>
                                    </NavLink>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                <div className="sidebar-bottom">
                    <NavLink
                        to="/notifications"
                        className="sidebar-nav-link"
                        onClick={onClose}
                    >
                        <FiBell size={19} />
                        <span>Notifications</span>
                    </NavLink>

                    <NavLink
                        to="/settings"
                        className="sidebar-nav-link"
                        onClick={onClose}
                    >
                        <FiSettings size={19} />
                        <span>Settings</span>
                    </NavLink>

                    <NavLink
                        to="/help"
                        className="sidebar-nav-link"
                        onClick={onClose}
                    >
                        <FiHelpCircle size={19} />
                        <span>Help & Support</span>
                    </NavLink>

                    <button
                        type="button"
                        className="sidebar-logout"
                        onClick={onLogout}
                    >
                        <FiLogOut size={19} />
                        <span>Sign Out</span>
                    </button>
                </div>

                <div className="sidebar-version">
                    Smart Shamba · Group 20
                </div>
            </aside>
        </>
    );
}
