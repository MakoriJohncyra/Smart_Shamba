import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiBarChart2,
  FiDownload,
  FiFileText,
} from "react-icons/fi";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useAuth } from "../context/AuthContext";
import {
  downloadReport,
  getReport,
} from "../services/reports.service";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

const REPORT_TYPES = [
  { id: "farm-overview", label: "Farm Overview" },
  { id: "animal-population", label: "Animal Population" },
  { id: "milk-production", label: "Milk Production" },
  { id: "feed-consumption", label: "Feed Consumption" },
  { id: "health-vaccination", label: "Health & Vaccination" },
];

const CHART_COLOURS = [
  "#08752f",
  "#4f8f64",
  "#8db89b",
  "#d3a64b",
  "#6b7f72",
  "#b4c8b8",
];

function isoDateDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

const INITIAL_FILTERS = {
  start_date: isoDateDaysAgo(30),
  end_date: todayIsoDate(),
};

function formatNumber(value) {
  return new Intl.NumberFormat("en-KE", {
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-KE", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function MetricGrid({ items }) {
  return (
    <div className="reports-metric-grid">
      {items.map((item) => (
        <article className="reports-metric" key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </article>
      ))}
    </div>
  );
}

function ChartPanel({ title, subtitle, children, hasData }) {
  return (
    <section className="dashboard-panel reports-chart-panel">
      <div className="dashboard-panel-header">
        <div>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <FiBarChart2 size={21} />
      </div>

      {hasData ? (
        <div className="reports-chart">{children}</div>
      ) : (
        <div className="dashboard-empty">
          No chart data is available for this period.
        </div>
      )}
    </section>
  );
}

function ReportTable({ columns, rows, emptyMessage }) {
  if (!rows?.length) {
    return (
      <div className="dashboard-empty">
        {emptyMessage || "No report records are available."}
      </div>
    );
  }

  return (
    <div className="reports-table-wrapper">
      <table className="reports-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id || index}>
              {columns.map((column) => (
                <td key={column.key}>
                  {column.render
                    ? column.render(row)
                    : row[column.key] ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FarmOverviewReport({ data }) {
  const rows = data?.farm_overview || [];

  const total = (key) =>
    rows.reduce((sum, row) => sum + Number(row[key] || 0), 0);

  const chartData = rows.map((farm) => ({
    name: farm.farm_name,
    animals: Number(farm.total_animals || 0),
    active: Number(farm.active_animals || 0),
  }));

  return (
    <>
      <MetricGrid
        items={[
          { label: "Total Animals", value: formatNumber(total("total_animals")) },
          { label: "Active Animals", value: formatNumber(total("active_animals")) },
          { label: "Milk Produced", value: `${formatNumber(total("total_milk_production"))} L` },
          { label: "Total Income", value: formatMoney(total("total_income")) },
          { label: "Total Expenses", value: formatMoney(total("total_expenses")) },
          { label: "Sales Revenue", value: formatMoney(total("total_sales_revenue")) },
        ]}
      />

      <ChartPanel
        title="Animals by Farm"
        subtitle="Total and active livestock"
        hasData={chartData.length > 0}
      >
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Bar dataKey="animals" name="Total animals" fill="#08752f" />
            <Bar dataKey="active" name="Active animals" fill="#8db89b" />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ReportTable
        rows={rows}
        columns={[
          { key: "farm_name", label: "Farm" },
          {
            key: "total_animals",
            label: "Animals",
            render: (row) => formatNumber(row.total_animals),
          },
          {
            key: "total_milk_production",
            label: "Milk",
            render: (row) => `${formatNumber(row.total_milk_production)} L`,
          },
          {
            key: "total_income",
            label: "Income",
            render: (row) => formatMoney(row.total_income),
          },
          {
            key: "total_expenses",
            label: "Expenses",
            render: (row) => formatMoney(row.total_expenses),
          },
          {
            key: "net_income",
            label: "Net Income",
            render: (row) =>
              formatMoney(
                Number(row.total_income || 0) -
                  Number(row.total_expenses || 0),
              ),
          },
        ]}
      />
    </>
  );
}

function AnimalPopulationReport({ data }) {
  const summary = data?.summary || {};
  const species = (data?.species_breakdown || []).map((item) => ({
    ...item,
    total_animals: Number(item.total_animals || 0),
  }));

  const breeds = (data?.breed_breakdown || []).map((item) => ({
    ...item,
    total_animals: Number(item.total_animals || 0),
  }));

  return (
    <>
      <MetricGrid
        items={[
          { label: "Total Animals", value: formatNumber(summary.total_animals) },
          { label: "Active", value: formatNumber(summary.active_animals) },
          { label: "Inactive", value: formatNumber(summary.inactive_animals) },
          { label: "Female", value: formatNumber(summary.female_animals) },
          { label: "Male", value: formatNumber(summary.male_animals) },
        ]}
      />

      <div className="reports-two-column">
        <ChartPanel
          title="Population by Species"
          hasData={species.length > 0}
        >
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={species}
                dataKey="total_animals"
                nameKey="species"
                outerRadius={90}
                label
              >
                {species.map((item, index) => (
                  <Cell
                    key={item.species}
                    fill={CHART_COLOURS[index % CHART_COLOURS.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel
          title="Population by Breed"
          hasData={breeds.length > 0}
        >
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={breeds.slice(0, 10)}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="breed" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="total_animals" fill="#08752f" />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>

      <ReportTable
        rows={breeds}
        columns={[
          { key: "breed", label: "Breed" },
          {
            key: "total_animals",
            label: "Animals",
            render: (row) => formatNumber(row.total_animals),
          },
        ]}
      />
    </>
  );
}

function MilkProductionReport({ data }) {
  const summary = data?.summary || {};
  const animals = data?.animal_breakdown || [];
  const trends = (data?.daily_trends || []).map((item) => ({
    ...item,
    date: formatDate(item.record_date),
    production: Number(item.total_production_litres || 0),
  }));

  return (
    <>
      <MetricGrid
        items={[
          {
            label: "Total Production",
            value: `${formatNumber(summary.total_production_litres)} L`,
          },
          { label: "Milk Records", value: formatNumber(summary.total_records) },
          {
            label: "Average per Record",
            value: `${formatNumber(summary.average_production_per_record)} L`,
          },
          { label: "Producing Animals", value: formatNumber(animals.length) },
        ]}
      />

      <ChartPanel
        title="Daily Milk Production"
        subtitle="Production within the selected period"
        hasData={trends.length > 0}
      >
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={trends}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip formatter={(value) => `${formatNumber(value)} L`} />
            <Line
              type="monotone"
              dataKey="production"
              name="Litres"
              stroke="#08752f"
              strokeWidth={3}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ReportTable
        rows={animals}
        columns={[
          {
            key: "animal",
            label: "Animal",
            render: (row) => row.animal_name || row.tag_number,
          },
          { key: "tag_number", label: "Tag Number" },
          {
            key: "total_production_litres",
            label: "Total Production",
            render: (row) => `${formatNumber(row.total_production_litres)} L`,
          },
          {
            key: "average_production_litres",
            label: "Average",
            render: (row) => `${formatNumber(row.average_production_litres)} L`,
          },
          {
            key: "total_records",
            label: "Records",
            render: (row) => formatNumber(row.total_records),
          },
        ]}
      />
    </>
  );
}

function FeedConsumptionReport({ data }) {
  const summary = data?.summary || {};
  const feedTypes = (data?.feed_type_breakdown || []).map((item) => ({
    ...item,
    expenditure: Number(item.total_expenditure || 0),
  }));

  return (
    <>
      <MetricGrid
        items={[
          { label: "Feed Records", value: formatNumber(summary.total_records) },
          {
            label: "Feed Expenditure",
            value: formatMoney(summary.total_feed_expenditure),
          },
          { label: "Feed Types Used", value: formatNumber(summary.feed_types_used) },
        ]}
      />

      <ChartPanel
        title="Expenditure by Feed Type"
        hasData={feedTypes.length > 0}
      >
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={feedTypes}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="feed_type" />
            <YAxis />
            <Tooltip formatter={(value) => formatMoney(value)} />
            <Bar dataKey="expenditure" fill="#08752f" />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ReportTable
        rows={feedTypes}
        columns={[
          { key: "feed_type", label: "Feed Type" },
          {
            key: "total_quantity",
            label: "Quantity",
            render: (row) => `${formatNumber(row.total_quantity)} ${row.unit}`,
          },
          {
            key: "total_expenditure",
            label: "Expenditure",
            render: (row) => formatMoney(row.total_expenditure),
          },
          {
            key: "total_records",
            label: "Records",
            render: (row) => formatNumber(row.total_records),
          },
        ]}
      />
    </>
  );
}

function HealthVaccinationReport({ data }) {
  const report = data?.data || data || {};
  const health = report.health_summary || {};
  const vaccinations = report.vaccination_summary || {};
  const diagnoses = (report.common_diagnoses || []).map((item) => ({
    ...item,
    count: Number(item.record_count || 0),
  }));
  const vaccines = report.vaccine_breakdown || [];

  return (
    <>
      <MetricGrid
        items={[
          { label: "Health Records", value: formatNumber(health.total_health_records) },
          { label: "Animals Treated", value: formatNumber(health.animals_treated) },
          { label: "Follow-ups", value: formatNumber(health.records_with_follow_up) },
          { label: "Vaccinations", value: formatNumber(vaccinations.total_vaccinations) },
          { label: "Overdue", value: formatNumber(vaccinations.overdue_vaccinations) },
          { label: "Due in 30 Days", value: formatNumber(vaccinations.upcoming_vaccinations) },
        ]}
      />

      <ChartPanel
        title="Common Diagnoses"
        hasData={diagnoses.length > 0}
      >
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={diagnoses}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="diagnosis" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" fill="#08752f" />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ReportTable
        rows={vaccines}
        columns={[
          { key: "vaccine_name", label: "Vaccine" },
          {
            key: "vaccination_count",
            label: "Vaccinations",
            render: (row) => formatNumber(row.vaccination_count),
          },
        ]}
      />
    </>
  );
}

export default function ReportsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const canViewFinancialReport = [
    "ADMINISTRATOR",
    "FARM_OWNER",
    "FARM_MANAGER",
  ].includes(user?.role);
  const availableReportTypes = REPORT_TYPES.filter(
    (type) => type.id !== "farm-overview" || canViewFinancialReport,
  );

  const [reportType, setReportType] = useState(
    canViewFinancialReport ? "farm-overview" : "animal-population",
  );
  const [draftFilters, setDraftFilters] = useState(INITIAL_FILTERS);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [downloading, setDownloading] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadReport() {
      setLoading(true);
      setError("");

      try {
        const data = await getReport(reportType, filters);

        if (!cancelled) {
          setReport(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              "Unable to load this report. Please try again.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadReport();

    return () => {
      cancelled = true;
    };
  }, [reportType, filters, reloadKey]);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const applyFilters = (event) => {
    event.preventDefault();

    if (
      draftFilters.start_date &&
      draftFilters.end_date &&
      draftFilters.start_date > draftFilters.end_date
    ) {
      setError("Start date cannot be later than end date.");
      return;
    }

    setFilters({ ...draftFilters });
  };

  const clearFilters = () => {
    const cleared = { start_date: "", end_date: "" };
    setDraftFilters(cleared);
    setFilters(cleared);
  };

  const handleDownload = async (format) => {
    setDownloading(format);
    setError("");

    try {
      await downloadReport(reportType, format, filters);
    } catch {
      setError(
        `Unable to download the ${format === "pdf" ? "PDF" : "Excel"} report.`,
      );
    } finally {
      setDownloading("");
    }
  };
const [sidebarOpen, setSidebarOpen] = useState(false);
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
  title="Reports & Analytics"
  subtitle="Inspect farm performance and export operational reports."
/>

        <div className="dashboard-content reports-content">
          <section className="herd-page-heading">
            <div>
              <span className="welcome-label">FARM INTELLIGENCE</span>
              <h2>Reports & Analytics</h2>
              <p>
                Analyse livestock, production, feeding, health, and financial
                performance.
              </p>
            </div>

            <div className="reports-export-buttons">
              <button
                type="button"
                className="herd-refresh-button"
                onClick={() => handleDownload("pdf")}
                disabled={loading || Boolean(downloading)}
              >
                <FiFileText />
                {downloading === "pdf" ? "Preparing PDF..." : "Export PDF"}
              </button>

              <button
                type="button"
                className="herd-add-button"
                onClick={() => handleDownload("excel")}
                disabled={loading || Boolean(downloading)}
              >
                <FiDownload />
                {downloading === "excel"
                  ? "Preparing Excel..."
                  : "Export Excel"}
              </button>
            </div>
          </section>

          <div className="reports-tabs" role="tablist">
            {availableReportTypes.map((type) => (
              <button
                key={type.id}
                type="button"
                role="tab"
                aria-selected={reportType === type.id}
                className={reportType === type.id ? "active" : ""}
                onClick={() => setReportType(type.id)}
              >
                {type.label}
              </button>
            ))}
          </div>

          <form className="reports-filters" onSubmit={applyFilters}>
            <label>
              Start Date
              <input
                type="date"
                value={draftFilters.start_date}
                max={draftFilters.end_date || todayIsoDate()}
                onChange={(event) =>
                  setDraftFilters((current) => ({
                    ...current,
                    start_date: event.target.value,
                  }))
                }
              />
            </label>

            <label>
              End Date
              <input
                type="date"
                value={draftFilters.end_date}
                min={draftFilters.start_date || undefined}
                max={todayIsoDate()}
                onChange={(event) =>
                  setDraftFilters((current) => ({
                    ...current,
                    end_date: event.target.value,
                  }))
                }
              />
            </label>

            <button type="submit" className="herd-add-button">
              Apply Filters
            </button>

            <button
              type="button"
              className="herd-refresh-button"
              onClick={clearFilters}
            >
              Clear
            </button>
          </form>

          {loading ? (
            <div className="dashboard-state" role="status">
              <div className="dashboard-loader" />
              <p>Loading report data...</p>
            </div>
          ) : error ? (
            <div className="dashboard-error">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="reports-results">
              {reportType === "farm-overview" && (
                <FarmOverviewReport data={report} />
              )}

              {reportType === "animal-population" && (
                <AnimalPopulationReport data={report} />
              )}

              {reportType === "milk-production" && (
                <MilkProductionReport data={report} />
              )}

              {reportType === "feed-consumption" && (
                <FeedConsumptionReport data={report} />
              )}

              {reportType === "health-vaccination" && (
                <HealthVaccinationReport data={report} />
              )}
            </div>
          )}
        </div>

        <MobileNavigation />
      </main>
    </div>
  );
}