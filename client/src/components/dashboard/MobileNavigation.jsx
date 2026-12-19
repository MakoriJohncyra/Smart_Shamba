import { NavLink } from "react-router-dom";
import {
  FiHome,
  FiUsers,
  FiActivity,
  FiDollarSign,
  FiGrid,
} from "react-icons/fi";

const navigation = [
  { name: "Home", path: "/dashboard", icon: FiHome },
  { name: "Herd", path: "/herd", icon: FiUsers },
  { name: "Operations", path: "/operations", icon: FiActivity },
  { name: "Finances", path: "/finances", icon: FiDollarSign },
  { name: "More", path: "/more", icon: FiGrid },
];

export default function MobileNavigation() {
    return (
        <nav className="mobile-bottom-navigation">
            {navigation.map((item) => {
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