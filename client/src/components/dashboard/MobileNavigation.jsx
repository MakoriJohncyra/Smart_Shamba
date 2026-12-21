import { NavLink } from "react-router-dom";

import {
  FiHome,
  FiUsers,
  FiPackage,
  FiDroplet,
  FiDollarSign,
} from "react-icons/fi";

import { useAuth } from "../../context/AuthContext";
import { hasPermission, PERMISSIONS } from "../../utils/permissions";

const navigation = [
  {
    name: "Home",
    path: "/dashboard",
    icon: FiHome,
  },
  {
    name: "Herd",
    path: "/herd",
    icon: FiUsers,
    permission: PERMISSIONS.VIEW_HERD,
  },
  {
    name: "Feed",
    path: "/feed",
    icon: FiPackage,
    permission: PERMISSIONS.VIEW_FEED,
  },
  {
    name: "Milk",
    path: "/milk",
    icon: FiDroplet,
    permission: PERMISSIONS.VIEW_MILK,
  },
  {
    name: "Finances",
    path: "/finances",
    icon: FiDollarSign,
    permission: PERMISSIONS.VIEW_FINANCE,
  },
];

export default function MobileNavigation() {
  const { user } = useAuth();

  const visibleNavigation = navigation.filter(
    (item) =>
      !item.permission || hasPermission(user, item.permission),
  );

  return (
    <nav className="mobile-bottom-navigation">
      {visibleNavigation.map((item) => {
        const Icon = item.icon;

        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/dashboard"}
            className={({ isActive }) =>
              `mobile-nav-item ${isActive ? "active" : ""}`
            }
          >
            <Icon size={21} />
            <span>{item.name}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}