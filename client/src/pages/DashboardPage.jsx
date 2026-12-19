
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiUsers,
  FiDroplet,
  FiDollarSign,
  FiActivity,
  FiRefreshCw,
} from "react-icons/fi";

import { useAuth } from "../context/AuthContext";
import { getDashboardData } from "../services/dashboard.service";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

export default function DashboardPage() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [dashboardData, setDashboardData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadDashboard = async () => {
        try {
            setLoading(true);
            setError("");

            const data = await getDashboardData();
            setDashboardData(data);
        } catch (err) {
            console.error("Dashboard loading failed:", err);

            setError(
                err.response?.data?.message ||
                "Unable to load your farm dashboard. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDashboard();
    }, []);

    const handleLogout = async () => {
        try {
            await logout();
            navigate("/login", { replace: true });
        } catch (err) {
            console.error("Logout failed:", err);
        }
    };

    const animals = dashboardData?.animals || [];
    const activeAnimals = animals.filter(
        (animal) => animal.status === "ACTIVE"
    );

    const milkTotal = Number(
        dashboardData?.milkSummary?.total_litres || 0
    );

    const feedCost = Number(
        dashboardData?.feedSummary?.total_cost || 0
    );

    const formatNumber = (value) =>
        new Intl.NumberFormat("en-KE", {
            maximumFractionDigits: 2,
        }).format(value);

    const stats = [
        {
            title: "Total Livestock",
            value: formatNumber(animals.length),
            description: `${activeAnimals.length} active animals`,
            icon: FiUsers,
        },
        {
            title: "Milk Production",
            value: `${formatNumber(milkTotal)} L`,
            description: "Total recorded production",
            icon: FiDroplet,
        },
        {
            title: "Feed Expenses",
            value: `KSh ${formatNumber(feedCost)}`,
            description: "Total recorded feed costs",
            icon: FiDollarSign,
        },
        {
            title: "Milk Records",
            value: formatNumber(
                dashboardData?.milkSummary?.total_records || 0
            ),
            description: "Production records",
            icon: FiActivity,
        },
    ];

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
                />

                <div className="dashboard-content">
                    <section className="dashboard-welcome">
                        <div>
                            <span className="welcome-label">FARM OVERVIEW</span>

                            <h2>
                                Welcome back,{" "}
                                {user?.full_name?.split(" ")[0] || "Farmer"}!
                            </h2>

                            <p>
                                Here's an overview of what's happening on your farm.
                            </p>

                            {dashboardData?.farm && (
                                <p className="farm-location">
                                    {dashboardData.farm.farm_name}
                                    {dashboardData.farm.location
                                        ? ` · ${dashboardData.farm.location}`
                                        : ""}
                                </p>
                            )}
                        </div>

                        <button
                            type="button"
                            className="dashboard-refresh-button"
                            onClick={loadDashboard}
                            disabled={loading}
                        >
                            <FiRefreshCw className={loading ? "refresh-spinning" : ""} />
                            Refresh
                        </button>
                    </section>

                    {loading ? (
                        <div className="dashboard-state">
                            <div className="dashboard-loader" />
                            <p>Loading your farm data...</p>
                        </div>
                    ) : error ? (
                        <div className="dashboard-error">
                            <p>{error}</p>
                            <button type="button" onClick={loadDashboard}>
                                Try Again
                            </button>
                        </div>
                    ) : (
                        <>
                            <section className="dashboard-stats-grid">
                                {stats.map((stat) => {
                                    const Icon = stat.icon;

                                    return (
                                        <article className="dashboard-stat-card" key={stat.title}>
                                            <div className="stat-card-top">
                                                <div className="stat-icon">
                                                    <Icon size={22} />
                                                </div>
                                            </div>

                                            <p className="stat-title">{stat.title}</p>
                                            <h3>{stat.value}</h3>
                                            <span className="stat-description">
                                                {stat.description}
                                            </span>
                                        </article>
                                    );
                                })}
                            </section>

                            <section className="dashboard-panels-grid">
                                <article className="dashboard-panel">
                                    <div className="dashboard-panel-header">
                                        <div>
                                            <h3>Livestock Overview</h3>
                                            <p>Your farm's animal population</p>
                                        </div>
                                        <FiUsers size={21} />
                                    </div>

                                    <div className="livestock-overview">
                                        <div>
                                            <strong>{animals.length}</strong>
                                            <span>Total animals</span>
                                        </div>

                                        <div>
                                            <strong>{activeAnimals.length}</strong>
                                            <span>Active animals</span>
                                        </div>

                                        <div>
                                            <strong>{animals.length - activeAnimals.length}</strong>
                                            <span>Other statuses</span>
                                        </div>
                                    </div>
                                </article>

                                <article className="dashboard-panel">
                                    <div className="dashboard-panel-header">
                                        <div>
                                            <h3>Top Milk Producers</h3>
                                            <p>Animals with the highest recorded production</p>
                                        </div>
                                        <FiDroplet size={21} />
                                    </div>

                                    {dashboardData?.topProducingAnimals?.length ? (
                                        <div className="producer-list">
                                            {dashboardData.topProducingAnimals
                                                .slice(0, 5)
                                                .map((animal, index) => (
                                                    <div
                                                        className="producer-row"
                                                        key={animal.animal_id || index}
                                                    >
                                                        <div className="producer-rank">
                                                            {index + 1}
                                                        </div>

                                                        <div className="producer-details">
                                                            <strong>
                                                                {animal.animal_name ||
                                                                    animal.tag_number ||
                                                                    "Unnamed animal"}
                                                            </strong>
                                                            <span>
                                                                {animal.tag_number || "No tag number"}
                                                            </span>
                                                        </div>

                                                        <strong className="producer-volume">
                                                            {formatNumber(
                                                                Number(animal.total_litres || 0)
                                                            )}{" "}
                                                            L
                                                        </strong>
                                                    </div>
                                                ))}
                                        </div>
                                    ) : (
                                        <div className="dashboard-empty">
                                            No milk production records available yet.
                                        </div>
                                    )}
                                </article>
                            </section>

                            <section className="dashboard-panel dashboard-production-panel">
                                <div className="dashboard-panel-header">
                                    <div>
                                        <h3>Milk Production Trend</h3>
                                        <p>Daily recorded milk production</p>
                                    </div>
                                    <FiActivity size={21} />
                                </div>

                                {dashboardData?.milkTrend?.length ? (
                                    <div className="production-trend-list">
                                        {dashboardData.milkTrend
                                            .slice(-7)
                                            .map((record, index) => (
                                                <div className="production-trend-row" key={index}>
                                                    <span>
                                                        {new Date(record.record_date).toLocaleDateString(
                                                            "en-KE",
                                                            {
                                                                day: "numeric",
                                                                month: "short",
                                                            }
                                                        )}
                                                    </span>

                                                    <div className="production-trend-track">
                                                        <div
                                                            className="production-trend-fill"
                                                            style={{
                                                                width: `${Math.max(
                                                                    ...dashboardData.milkTrend.map((item) =>
                                                                        Number(item.total_litres || 0)
                                                                    ),
                                                                    1
                                                                ) === 0
                                                                        ? 0
                                                                        : (Number(record.total_litres || 0) /
                                                                            Math.max(
                                                                                ...dashboardData.milkTrend.map(
                                                                                    (item) =>
                                                                                        Number(item.total_litres || 0)
                                                                                ),
                                                                                1
                                                                            )) *
                                                                        100
                                                                    }%`,
                                                            }}
                                                        />
                                                    </div>

                                                    <strong>
                                                        {formatNumber(
                                                            Number(record.total_litres || 0)
                                                        )}{" "}
                                                        L
                                                    </strong>
                                                </div>
                                            ))}
                                    </div>
                                ) : (
                                    <div className="dashboard-empty">
                                        No production trend data available yet.
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                </div>

                <MobileNavigation />
            </main>
        </div>
    );
}
