
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiDollarSign,
  FiTrendingUp,
  FiTrendingDown,
  FiActivity,
  FiPlus,
  FiSearch,
  FiRefreshCw,
  FiEdit2,
  FiTrash2,
  FiX,
  FiFilter,
  FiPieChart,
  FiArrowUpRight,
  FiArrowDownRight,
  FiAlertCircle,
} from "react-icons/fi";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";
import { useAuth } from "../context/AuthContext";

import { getFarms } from "../services/farm.service";

import {
  getFinancialTransactions,
  getFinancialSummary,
  getFinancialAnalytics,
  createFinancialTransaction,
  updateFinancialTransaction,
  deleteFinancialTransaction,
} from "../services/finance.service";

const ROLES = {
  ADMINISTRATOR: "ADMINISTRATOR",
  FARM_OWNER: "FARM_OWNER",
  FARM_MANAGER: "FARM_MANAGER",
};

function getLocalDate() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

const EMPTY_FORM = {
  farm_id: "",
  transaction_type: "INCOME",
  category: "",
  amount: "",
  transaction_date: getLocalDate(),
  description: "",
};

function formatCurrency(value) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatMonth(value) {
  if (!value) return "";

  const date = new Date(`${value}-01T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-KE", {
    month: "short",
    year: "2-digit",
  });
}

function getErrorMessage(error) {
  return (
    error?.response?.data?.message ||
    error?.message ||
    "Something went wrong. Please try again."
  );
}

function StatCard({ title, value, icon: Icon, type, description }) {
  return (
    <div className={`finance-stat-card finance-stat-${type}`}>
      <div className="finance-stat-top">
        <span className="finance-stat-label">{title}</span>

        <span className="finance-stat-icon">
          <Icon size={19} />
        </span>
      </div>

      <h2>{value}</h2>

      <p>{description}</p>
    </div>
  );
}

export default function FinancePage() {
  const { user, logout } = useAuth();

  const isAdministrator = user?.role === ROLES.ADMINISTRATOR;

  const canManageTransactions = [
    ROLES.ADMINISTRATOR,
    ROLES.FARM_OWNER,
    ROLES.FARM_MANAGER,
  ].includes(user?.role);

  const canDeleteTransactions = [
    ROLES.ADMINISTRATOR,
    ROLES.FARM_OWNER,
  ].includes(user?.role);

  // Sidebar mobile drawer
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Finance data
  const [transactions, setTransactions] = useState([]);

  const [summary, setSummary] = useState({
    total_income: 0,
    total_expenses: 0,
    net_profit: 0,
    transaction_count: 0,
  });

  const [categoryBreakdown, setCategoryBreakdown] = useState([]);
  const [analytics, setAnalytics] = useState([]);
  const [farms, setFarms] = useState([]);

  // Farm selection
  const [selectedFarm, setSelectedFarm] = useState("");

  // Transaction filters
  const [filters, setFilters] = useState({
    transaction_type: "",
    category: "",
    start_date: "",
    end_date: "",
    min_amount: "",
    max_amount: "",
  });

  // Transaction form
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);

  // Loading and feedback
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Load finance information
  const loadFinanceData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const summaryFilters = {
        start_date: filters.start_date,
        end_date: filters.end_date,

        ...(isAdministrator && selectedFarm
          ? { farm_id: selectedFarm }
          : {}),
      };

      const transactionFilters = {
        transaction_type: filters.transaction_type,
        category: filters.category,
        start_date: filters.start_date,
        end_date: filters.end_date,
        min_amount: filters.min_amount,
        max_amount: filters.max_amount,
      };

      const [
        transactionResult,
        summaryResult,
        analyticsResult,
      ] = await Promise.all([
        getFinancialTransactions(transactionFilters),
        getFinancialSummary(summaryFilters),
        getFinancialAnalytics(summaryFilters),
      ]);

      setTransactions(transactionResult?.transactions || []);

      setSummary(
        summaryResult?.summary || {
          total_income: 0,
          total_expenses: 0,
          net_profit: 0,
          transaction_count: 0,
        }
      );

      setCategoryBreakdown(
        summaryResult?.category_breakdown || []
      );

      setAnalytics(
        analyticsResult?.analytics || []
      );
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [filters, isAdministrator, selectedFarm]);

  useEffect(() => {
    loadFinanceData();
  }, [loadFinanceData]);

  // Load farms for administrators
  useEffect(() => {
    if (!isAdministrator) return;

    let active = true;

    const loadFarms = async () => {
      try {
        const farmList = await getFarms();

        if (active) {
          setFarms(Array.isArray(farmList) ? farmList : []);
        }
      } catch (farmError) {
        if (active) {
          setError(getErrorMessage(farmError));
        }
      }
    };

    loadFarms();

    return () => {
      active = false;
    };
  }, [isAdministrator]);

  // Prepare monthly chart data
  const chartData = useMemo(
    () =>
      analytics.map((item) => ({
        ...item,
        month_label: formatMonth(item.month),
        total_income: Number(item.total_income || 0),
        total_expenses: Number(item.total_expenses || 0),
        net_profit: Number(item.net_profit || 0),
      })),
    [analytics]
  );

  const incomeCategories = categoryBreakdown.filter(
    (item) => item.transaction_type === "INCOME"
  );

  const expenseCategories = categoryBreakdown.filter(
    (item) => item.transaction_type === "EXPENSE"
  );

  // Open create form
  const openCreateForm = () => {
    setEditingId(null);

    setForm({
      ...EMPTY_FORM,
      transaction_date: getLocalDate(),
      farm_id: isAdministrator
        ? selectedFarm || ""
        : user?.farm_id || "",
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  };

  // Open edit form
  const openEditForm = (transaction) => {
    setEditingId(transaction.transaction_id);

    setForm({
      farm_id: transaction.farm_id || "",
      transaction_type: transaction.transaction_type || "INCOME",
      category: transaction.category || "",
      amount: transaction.amount ?? "",
      transaction_date: String(
        transaction.transaction_date || ""
      ).slice(0, 10),
      description: transaction.description || "",
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  };

  // Close transaction form
  const closeForm = () => {
    if (saving) return;

    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  // Form input changes
  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  // Create or update transaction
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.category.trim()) {
      setError("Please enter a transaction category.");
      return;
    }

    if (
      form.amount === "" ||
      !Number.isFinite(Number(form.amount)) ||
      Number(form.amount) < 0 ||
      Number(form.amount) > 9999999999.99
    ) {
      setError("Please enter a valid transaction amount.");
      return;
    }

    if (!form.transaction_date) {
      setError("Please select the transaction date.");
      return;
    }

    if (isAdministrator && !editingId && !form.farm_id) {
      setError("Please select the farm for this transaction.");
      return;
    }

    const payload = {
      transaction_type: form.transaction_type,
      category: form.category.trim(),
      amount: Number(form.amount),
      transaction_date: form.transaction_date,
      description: form.description.trim(),
    };

    if (isAdministrator && !editingId) {
      payload.farm_id = Number(form.farm_id);
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      if (editingId) {
        await updateFinancialTransaction(editingId, payload);

        setSuccess("Transaction updated successfully.");
      } else {
        await createFinancialTransaction(payload);

        setSuccess("Transaction recorded successfully.");
      }

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);

      await loadFinanceData();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSaving(false);
    }
  };

  // Delete transaction
  const handleDelete = async (transaction) => {
    const confirmed = window.confirm(
      `Delete this ${transaction.transaction_type?.toLowerCase()} transaction of ${formatCurrency(
        transaction.amount
      )}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await deleteFinancialTransaction(
        transaction.transaction_id
      );

      setSuccess("Transaction deleted successfully.");

      await loadFinanceData();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    }
  };

  // Filter changes
  const handleFilterChange = (event) => {
    const { name, value } = event.target;

    setFilters((current) => ({
      ...current,
      [name]: value,
    }));
  };

  // Reset filters
  const resetFilters = () => {
    setFilters({
      transaction_type: "",
      category: "",
      start_date: "",
      end_date: "",
      min_amount: "",
      max_amount: "",
    });
  };

  // Get farm name
  const getFarmName = (farmId) => {
    const farm = farms.find(
      (item) => String(item.farm_id) === String(farmId)
    );

    return (
      farm?.farm_name ||
      farm?.name ||
      `Farm #${farmId}`
    );
  };

  return (
    <div className="dashboard-layout finance-page">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={logout}
      />

      <main className="dashboard-main">
        <DashboardHeader
          user={user}
          onMenuClick={() => setSidebarOpen(true)}
          title="Sales & Expenses"
          subtitle="Track your farm income, expenses and financial performance."
        />

        <div className="finance-content">

          {/* Page heading */}
          <div className="finance-page-heading">
            <div>
              <span className="finance-eyebrow">
                FINANCIAL MANAGEMENT
              </span>

              <h1>Sales & Expenses</h1>

              <p>
                Keep track of the money coming into and going out of your farm.
              </p>
            </div>

            {canManageTransactions && (
              <button
                type="button"
                className="finance-primary-button"
                onClick={openCreateForm}
              >
                <FiPlus size={18} />
                Record Transaction
              </button>
            )}
          </div>

          {/* Error message */}
          {error && (
            <div className="finance-alert finance-alert-error">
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

          {/* Success message */}
          {success && (
            <div className="finance-alert finance-alert-success">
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

          {/* Administrator farm selector */}
          {isAdministrator && (
            <div className="finance-farm-selector">
              <label htmlFor="finance-farm">
                Financial overview
              </label>

              <select
                id="finance-farm"
                value={selectedFarm}
                onChange={(event) =>
                  setSelectedFarm(event.target.value)
                }
              >
                <option value="">All farms</option>

                {farms.map((farm) => (
                  <option
                    key={farm.farm_id}
                    value={farm.farm_id}
                  >
                    {farm.farm_name ||
                      farm.name ||
                      `Farm #${farm.farm_id}`}
                  </option>
                ))}
              </select>

              <span>
                Choose a farm to filter the summary and monthly analytics.
              </span>
            </div>
          )}

          {/* Summary cards */}
          <section className="finance-stats-grid">
            <StatCard
              title="Total Income"
              value={formatCurrency(summary.total_income)}
              icon={FiTrendingUp}
              type="income"
              description="Money received"
            />

            <StatCard
              title="Total Expenses"
              value={formatCurrency(summary.total_expenses)}
              icon={FiTrendingDown}
              type="expense"
              description="Money spent"
            />

            <StatCard
              title="Net Profit"
              value={formatCurrency(summary.net_profit)}
              icon={FiDollarSign}
              type="profit"
              description="Income minus expenses"
            />

            <StatCard
              title="Transactions"
              value={Number(
                summary.transaction_count || 0
              ).toLocaleString("en-KE")}
              icon={FiActivity}
              type="count"
              description="Recorded transactions"
            />
          </section>

          {/* Filters */}
          <section className="finance-panel finance-filter-panel">
            <div className="finance-section-heading">
              <div>
                <h2>
                  <FiFilter size={18} />
                  Filter transactions
                </h2>

                <p>
                  Find transactions using the filters below.
                </p>
              </div>

              <button
                type="button"
                className="finance-text-button"
                onClick={resetFilters}
              >
                Clear filters
              </button>
            </div>

            <div className="finance-filters-grid">
              <div className="finance-field">
                <label htmlFor="filter-type">
                  Transaction type
                </label>

                <select
                  id="filter-type"
                  name="transaction_type"
                  value={filters.transaction_type}
                  onChange={handleFilterChange}
                >
                  <option value="">All types</option>
                  <option value="INCOME">Income</option>
                  <option value="EXPENSE">Expense</option>
                </select>
              </div>

              <div className="finance-field">
                <label htmlFor="filter-category">
                  Category
                </label>

                <input
                  id="filter-category"
                  name="category"
                  value={filters.category}
                  onChange={handleFilterChange}
                  placeholder="e.g. Milk sales"
                />
              </div>

              <div className="finance-field">
                <label htmlFor="filter-start">
                  From date
                </label>

                <input
                  id="filter-start"
                  type="date"
                  name="start_date"
                  value={filters.start_date}
                  onChange={handleFilterChange}
                />
              </div>

              <div className="finance-field">
                <label htmlFor="filter-end">
                  To date
                </label>

                <input
                  id="filter-end"
                  type="date"
                  name="end_date"
                  value={filters.end_date}
                  onChange={handleFilterChange}
                />
              </div>

              <div className="finance-field">
                <label htmlFor="filter-min">
                  Minimum amount
                </label>

                <input
                  id="filter-min"
                  type="number"
                  min="0"
                  step="0.01"
                  name="min_amount"
                  value={filters.min_amount}
                  onChange={handleFilterChange}
                  placeholder="0.00"
                />
              </div>

              <div className="finance-field">
                <label htmlFor="filter-max">
                  Maximum amount
                </label>

                <input
                  id="filter-max"
                  type="number"
                  min="0"
                  step="0.01"
                  name="max_amount"
                  value={filters.max_amount}
                  onChange={handleFilterChange}
                  placeholder="e.g. 50000"
                />
              </div>
            </div>
          </section>

          {/* Transaction history */}
          <section className="finance-panel finance-transactions-panel">
            <div className="finance-section-heading">
              <div>
                <h2>Transaction history</h2>

                <p>
                  {transactions.length} transaction
                  {transactions.length === 1 ? "" : "s"} found
                </p>
              </div>

              <button
                type="button"
                className="finance-icon-button"
                onClick={loadFinanceData}
                title="Refresh transactions"
                aria-label="Refresh transactions"
              >
                <FiRefreshCw size={17} />
              </button>
            </div>

            {isAdministrator && selectedFarm && (
              <p className="finance-info-note">
                The transaction list includes all farms. The selected farm
                filter applies to the summary and analytics above.
              </p>
            )}

            {loading ? (
              <div className="finance-empty-state">
                <FiRefreshCw
                  className="finance-loading-icon"
                  size={25}
                />

                <p>Loading financial records...</p>
              </div>
            ) : transactions.length === 0 ? (
              <div className="finance-empty-state">
                <FiSearch size={30} />

                <h3>No transactions found</h3>

                <p>
                  There are no transactions matching your current filters.
                </p>
              </div>
            ) : (
              <div className="finance-table-wrapper">
                <table className="finance-table">
                  <thead>
                    <tr>
                      <th>Date</th>

                      {isAdministrator && <th>Farm</th>}

                      <th>Category</th>
                      <th>Type</th>
                      <th>Description</th>

                      <th className="finance-amount-cell">
                        Amount
                      </th>

                      {canManageTransactions && <th>Actions</th>}
                    </tr>
                  </thead>

                  <tbody>
                    {transactions.map((transaction) => (
                      <tr key={transaction.transaction_id}>
                        <td>
                          {formatDate(transaction.transaction_date)}
                        </td>

                        {isAdministrator && (
                          <td>
                            {transaction.farm_name ||
                              getFarmName(transaction.farm_id)}
                          </td>
                        )}

                        <td className="finance-category-cell">
                          {transaction.category || "Uncategorized"}
                        </td>

                        <td>
                          <span
                            className={`finance-type-badge ${
                              transaction.transaction_type === "INCOME"
                                ? "income"
                                : "expense"
                            }`}
                          >
                            {transaction.transaction_type === "INCOME"
                              ? "Income"
                              : "Expense"}
                          </span>
                        </td>

                        <td className="finance-description-cell">
                          {transaction.description || "—"}
                        </td>

                        <td
                          className={`finance-amount-cell ${
                            transaction.transaction_type === "INCOME"
                              ? "positive"
                              : "negative"
                          }`}
                        >
                          {transaction.transaction_type === "INCOME"
                            ? "+"
                            : "-"}

                          {formatCurrency(transaction.amount)}
                        </td>

                        {canManageTransactions && (
                          <td>
                            <div className="finance-row-actions">
                              {transaction.sale_id ? (
                                <span
                                  className="finance-linked-note"
                                  title="Edit or delete this income through its sale"
                                >
                                  Managed in Sales
                                </span>
                              ) : transaction.feed_record_id ? (
                                <span
                                  className="finance-linked-note"
                                  title="Edit or delete this expense through its feed record"
                                >
                                  Managed in Feed
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="finance-action-edit"
                                    onClick={() =>
                                      openEditForm(transaction)
                                    }
                                    title="Edit transaction"
                                    aria-label="Edit transaction"
                                  >
                                    <FiEdit2 size={16} />
                                  </button>

                                  {canDeleteTransactions && (
                                    <button
                                      type="button"
                                      className="finance-action-delete"
                                      onClick={() =>
                                        handleDelete(transaction)
                                      }
                                      title="Delete transaction"
                                      aria-label="Delete transaction"
                                    >
                                      <FiTrash2 size={16} />
                                    </button>
                                  )}
                                </>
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

          {/* Analytics */}
          <section className="finance-analytics-grid">
            <div className="finance-panel finance-chart-panel">
              <div className="finance-section-heading">
                <div>
                  <h2>
                    <FiActivity size={18} />
                    Monthly performance
                  </h2>

                  <p>
                    Income and expenses over time.
                  </p>
                </div>
              </div>

              {chartData.length === 0 ? (
                <div className="finance-chart-empty">
                  No monthly analytics available for this period.
                </div>
              ) : (
                <div className="finance-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{
                        top: 12,
                        right: 12,
                        left: 8,
                        bottom: 4,
                      }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />

                      <XAxis
                        dataKey="month_label"
                        tick={{ fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />

                      <YAxis
                        tick={{ fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(value) =>
                          value >= 1000
                            ? `${(value / 1000).toFixed(0)}k`
                            : value
                        }
                      />

                      <Tooltip
                        formatter={(value) =>
                          formatCurrency(value)
                        }
                      />

                      <Legend />

                      <Bar
                        dataKey="total_income"
                        name="Income"
                        fill="#16a34a"
                        radius={[5, 5, 0, 0]}
                      />

                      <Bar
                        dataKey="total_expenses"
                        name="Expenses"
                        fill="#ef4444"
                        radius={[5, 5, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Category breakdown */}
            <div className="finance-panel finance-breakdown-panel">
              <div className="finance-section-heading">
                <div>
                  <h2>
                    <FiPieChart size={18} />
                    Category breakdown
                  </h2>

                  <p>
                    How money is earned and spent by category.
                  </p>
                </div>
              </div>

              <div className="finance-breakdown-section">
                <h3>
                  <FiArrowUpRight size={17} />
                  Income categories
                </h3>

                {incomeCategories.length === 0 ? (
                  <p className="finance-no-categories">
                    No income categories recorded.
                  </p>
                ) : (
                  incomeCategories.map((item, index) => (
                    <div
                      className="finance-category-row"
                      key={`income-${item.category}-${index}`}
                    >
                      <div>
                        <span>
                          {item.category || "Uncategorized"}
                        </span>

                        <small>
                          {item.transaction_count || 0} transactions
                        </small>
                      </div>

                      <strong className="positive">
                        {formatCurrency(item.total_amount)}
                      </strong>
                    </div>
                  ))
                )}
              </div>

              <div className="finance-breakdown-divider" />

              <div className="finance-breakdown-section">
                <h3>
                  <FiArrowDownRight size={17} />
                  Expense categories
                </h3>

                {expenseCategories.length === 0 ? (
                  <p className="finance-no-categories">
                    No expense categories recorded.
                  </p>
                ) : (
                  expenseCategories.map((item, index) => (
                    <div
                      className="finance-category-row"
                      key={`expense-${item.category}-${index}`}
                    >
                      <div>
                        <span>
                          {item.category || "Uncategorized"}
                        </span>

                        <small>
                          {item.transaction_count || 0} transactions
                        </small>
                      </div>

                      <strong className="negative">
                        {formatCurrency(item.total_amount)}
                      </strong>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </main>

      <MobileNavigation />

      {/* Create / Edit transaction modal */}
      {showForm && (
        <div
          className="finance-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeForm();
            }
          }}
        >
          <div
            className="finance-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="finance-form-title"
          >
            <div className="finance-modal-header">
              <div>
                <span className="finance-eyebrow">
                  FINANCIAL MANAGEMENT
                </span>

                <h2 id="finance-form-title">
                  {editingId
                    ? "Edit transaction"
                    : "Record transaction"}
                </h2>
              </div>

              <button
                type="button"
                className="finance-modal-close"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
              >
                <FiX size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {isAdministrator && !editingId && (
                <div className="finance-field">
                  <label htmlFor="form-farm">
                    Farm *
                  </label>

                  <select
                    id="form-farm"
                    name="farm_id"
                    value={form.farm_id}
                    onChange={handleFormChange}
                    required
                  >
                    <option value="">
                      Select a farm
                    </option>

                    {farms.map((farm) => (
                      <option
                        key={farm.farm_id}
                        value={farm.farm_id}
                      >
                        {farm.farm_name ||
                          farm.name ||
                          `Farm #${farm.farm_id}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="finance-form-grid">
                <div className="finance-field">
                  <label htmlFor="form-type">
                    Transaction type *
                  </label>

                  <select
                    id="form-type"
                    name="transaction_type"
                    value={form.transaction_type}
                    onChange={handleFormChange}
                    required
                  >
                    <option value="INCOME">Income</option>
                    <option value="EXPENSE">Expense</option>
                  </select>
                </div>

                <div className="finance-field">
                  <label htmlFor="form-amount">
                    Amount (KES) *
                  </label>

                  <input
                    id="form-amount"
                    type="number"
                    name="amount"
                    min="0"
                    max="9999999999.99"
                    step="0.01"
                    value={form.amount}
                    onChange={handleFormChange}
                    placeholder="Enter amount"
                    required
                  />
                </div>

                <div className="finance-field">
                  <label htmlFor="form-category">
                    Category *
                  </label>

                  <input
                    id="form-category"
                    type="text"
                    name="category"
                    maxLength="100"
                    value={form.category}
                    onChange={handleFormChange}
                    placeholder="e.g. Milk sales, Feed purchase"
                    required
                  />
                </div>

                <div className="finance-field">
                  <label htmlFor="form-date">
                    Transaction date *
                  </label>

                  <input
                    id="form-date"
                    type="date"
                    name="transaction_date"
                    value={form.transaction_date}
                    onChange={handleFormChange}
                    required
                  />
                </div>
              </div>

              <div className="finance-field">
                <label htmlFor="form-description">
                  Description
                </label>

                <textarea
                  id="form-description"
                  name="description"
                  rows="3"
                  value={form.description}
                  onChange={handleFormChange}
                  placeholder="Add any additional details..."
                />
              </div>

              <div className="finance-modal-actions">
                <button
                  type="button"
                  className="finance-secondary-button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="finance-primary-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save changes"
                      : "Record transaction"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
