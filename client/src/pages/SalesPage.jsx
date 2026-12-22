
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiDollarSign,
  FiTrendingUp,
  FiShoppingBag,
  FiActivity,
  FiPlus,
  FiRefreshCw,
  FiEdit2,
  FiTrash2,
  FiX,
  FiFilter,
  FiAlertCircle,
  FiCalendar,
  FiPackage,
} from "react-icons/fi";

import {
  Bar,
  BarChart,
  CartesianGrid,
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
import { getAnimals } from "../services/herd.service";

import {
  getSales,
  getSalesSummary,
  getSalesAnalytics,
  createSale,
  updateSale,
  deleteSale,
} from "../services/sales.service";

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
  animal_id: "",
  product_description: "",
  quantity: "",
  unit: "kg",
  unit_price: "",
  buyer_name: "",
  sale_date: getLocalDate(),
};

const EMPTY_FILTERS = {
  product_description: "",
  buyer_name: "",
  start_date: "",
  end_date: "",
  min_amount: "",
  max_amount: "",
};

function formatCurrency(value) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-KE", {
    maximumFractionDigits: 2,
  });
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
    <div className={`sales-stat-card sales-stat-${type}`}>
      <div className="sales-stat-top">
        <span className="sales-stat-label">{title}</span>

        <span className="sales-stat-icon">
          <Icon size={19} />
        </span>
      </div>

      <h2>{value}</h2>
      <p>{description}</p>
    </div>
  );
}

export default function SalesPage() {
  const { user, logout } = useAuth();

  const isAdministrator = user?.role === ROLES.ADMINISTRATOR;

  const canManageSales = [
    ROLES.ADMINISTRATOR,
    ROLES.FARM_OWNER,
    ROLES.FARM_MANAGER,
  ].includes(user?.role);

  const canDeleteSales = [
    ROLES.ADMINISTRATOR,
    ROLES.FARM_OWNER,
  ].includes(user?.role);

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [sales, setSales] = useState([]);
  const [summary, setSummary] = useState({
    total_revenue: 0,
    total_sales: 0,
    average_sale_value: 0,
  });
  const [analytics, setAnalytics] = useState([]);
  const [farms, setFarms] = useState([]);
  const [animals, setAnimals] = useState([]);

  const [selectedFarm, setSelectedFarm] = useState("");

  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadSalesData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const listFilters = {
        product_description: filters.product_description,
        buyer_name: filters.buyer_name,
        start_date: filters.start_date,
        end_date: filters.end_date,
        min_amount: filters.min_amount,
        max_amount: filters.max_amount,
      };

      const overviewFilters = {
        start_date: filters.start_date,
        end_date: filters.end_date,
        ...(isAdministrator && selectedFarm
          ? { farm_id: selectedFarm }
          : {}),
      };

      const [salesResult, summaryResult, analyticsResult] =
        await Promise.all([
          getSales(listFilters),
          getSalesSummary(overviewFilters),
          getSalesAnalytics(overviewFilters),
        ]);

      setSales(salesResult?.sales || []);

      setSummary(
        summaryResult?.summary || {
          total_revenue: 0,
          total_sales: 0,
          average_sale_value: 0,
        },
      );

      setAnalytics(analyticsResult?.analytics || []);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [filters, isAdministrator, selectedFarm]);

  useEffect(() => {
    loadSalesData();
  }, [loadSalesData]);

  // Load farm choices for administrators.
  useEffect(() => {
    if (!isAdministrator) return;

    let active = true;

    const loadFarmList = async () => {
      try {
        const result = await getFarms();

        if (active) {
          setFarms(Array.isArray(result) ? result : []);
        }
      } catch (farmError) {
        if (active) {
          setError(getErrorMessage(farmError));
        }
      }
    };

    loadFarmList();

    return () => {
      active = false;
    };
  }, [isAdministrator]);

  // Load animals for users working within their assigned farm.
  useEffect(() => {
    if (isAdministrator) return;

    let active = true;

    const loadAnimalList = async () => {
      try {
        const result = await getAnimals();

        if (active) {
          setAnimals(Array.isArray(result) ? result : []);
        }
      } catch (animalError) {
        if (active) {
          console.error("Could not load animals for sales form:", animalError);
        }
      }
    };

    loadAnimalList();

    return () => {
      active = false;
    };
  }, [isAdministrator]);

  const chartData = useMemo(
    () =>
      analytics.map((item) => ({
        ...item,
        month_label: formatMonth(item.month),
        total_revenue: Number(item.total_revenue || 0),
        total_sales: Number(item.total_sales || 0),
      })),
    [analytics],
  );

  const calculatedTotal = useMemo(() => {
    const quantity = Number(form.quantity || 0);
    const unitPrice = Number(form.unit_price || 0);

    if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) {
      return 0;
    }

    return quantity * unitPrice;
  }, [form.quantity, form.unit_price]);

  const openCreateForm = () => {
    setEditingId(null);

    setForm({
      ...EMPTY_FORM,
      sale_date: getLocalDate(),
      farm_id: isAdministrator ? selectedFarm : user?.farm_id || "",
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const openEditForm = (sale) => {
    setEditingId(sale.sale_id);

    setForm({
      farm_id: sale.farm_id || "",
      animal_id: sale.animal_id || "",
      product_description: sale.product_description || "",
      quantity: sale.quantity ?? "",
      unit: sale.unit || "kg",
      unit_price: sale.unit_price ?? "",
      buyer_name: sale.buyer_name || "",
      sale_date: String(sale.sale_date || "").slice(0, 10),
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;

    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.product_description.trim()) {
      setError("Please enter the product or item sold.");
      return;
    }

    if (
      form.quantity === "" ||
      !Number.isFinite(Number(form.quantity)) ||
      Number(form.quantity) <= 0 ||
      Number(form.quantity) > 99999999.99
    ) {
      setError("Please enter a valid quantity greater than zero.");
      return;
    }

    if (!form.unit.trim()) {
      setError("Please enter the unit of measurement.");
      return;
    }

    if (
      form.unit_price === "" ||
      !Number.isFinite(Number(form.unit_price)) ||
      Number(form.unit_price) < 0 ||
      Number(form.unit_price) > 99999999.99
    ) {
      setError("Please enter a valid unit price.");
      return;
    }

    if (!form.sale_date) {
      setError("Please select the sale date.");
      return;
    }

    if (isAdministrator && !editingId && !form.farm_id) {
      setError("Please select the farm for this sale.");
      return;
    }

    // Build the sale payload.
    const payload = {
      product_description: form.product_description.trim(),
      quantity: Number(form.quantity),
      unit: form.unit.trim(),
      unit_price: Number(form.unit_price),
      buyer_name: form.buyer_name.trim(),
      sale_date: form.sale_date,
    };

    // Only non-administrators submit an animal association.
    // Administrators do not overwrite the existing animal association
    // when editing a sale.
    if (!isAdministrator) {
      payload.animal_id = form.animal_id
        ? Number(form.animal_id)
        : null;
    } else if (!editingId) {
      payload.animal_id = null;
    }

    if (isAdministrator && !editingId) {
      payload.farm_id = Number(form.farm_id);
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      if (editingId) {
        await updateSale(editingId, payload);
        setSuccess("Sale record updated successfully.");
      } else {
        await createSale(payload);
        setSuccess("Sale recorded successfully.");
      }

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);

      await loadSalesData();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (sale) => {
    const confirmed = window.confirm(
      `Delete the sale record for "${sale.product_description}" worth ${formatCurrency(
        sale.total_amount,
      )}? This action cannot be undone.`,
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await deleteSale(sale.sale_id);

      setSuccess("Sale record deleted successfully.");
      await loadSalesData();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    }
  };

  const handleFilterChange = (event) => {
    const { name, value } = event.target;

    setFilters((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
  };

  const handleRefresh = () => {
    loadSalesData();
  };

  const getFarmName = (farmId, saleFarmName) => {
    if (saleFarmName) return saleFarmName;

    const farm = farms.find(
      (item) => String(item.farm_id) === String(farmId),
    );

    return farm?.farm_name || farm?.name || `Farm #${farmId}`;
  };

  return (
    <div className="dashboard-layout sales-page">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={logout}
      />

      <main className="dashboard-main">
        <DashboardHeader
          user={user}
          onMenuClick={() => setSidebarOpen(true)}
          title="Sales Records"
          subtitle="Record product sales and monitor your farm revenue."
        />

        <div className="sales-content">
          {/* Page heading */}
          <div className="sales-page-heading">
            <div>
              <span className="sales-eyebrow">SALES MANAGEMENT</span>
              <h1>Sales Records</h1>
              <p>
                Keep track of products sold, buyers, quantities and revenue.
              </p>
            </div>

            {canManageSales && (
              <button
                type="button"
                className="sales-primary-button"
                onClick={openCreateForm}
              >
                <FiPlus size={18} />
                Record a Sale
              </button>
            )}
          </div>

          {/* Feedback */}
          {error && (
            <div className="sales-alert sales-alert-error">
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
            <div className="sales-alert sales-alert-success">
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
            <div className="sales-farm-selector">
              <label htmlFor="sales-farm">Sales overview</label>

              <select
                id="sales-farm"
                value={selectedFarm}
                onChange={(event) => setSelectedFarm(event.target.value)}
              >
                <option value="">All farms</option>

                {farms.map((farm) => (
                  <option key={farm.farm_id} value={farm.farm_id}>
                    {farm.farm_name || farm.name || `Farm #${farm.farm_id}`}
                  </option>
                ))}
              </select>

              <span>
                This selection filters the summary and monthly chart. The
                sales table below displays records from all farms.
              </span>
            </div>
          )}

          {/* Summary cards */}
          <section className="sales-stats-grid">
            <StatCard
              title="Total Revenue"
              value={formatCurrency(summary.total_revenue)}
              icon={FiTrendingUp}
              type="revenue"
              description="Revenue from recorded sales"
            />

            <StatCard
              title="Total Sales"
              value={formatNumber(summary.total_sales)}
              icon={FiShoppingBag}
              type="count"
              description="Number of sale records"
            />

            <StatCard
              title="Average Sale"
              value={formatCurrency(summary.average_sale_value)}
              icon={FiDollarSign}
              type="average"
              description="Average value per sale"
            />

            <StatCard
              title="Products Recorded"
              value={formatNumber(
                new Set(sales.map((sale) => sale.product_description)).size,
              )}
              icon={FiPackage}
              type="products"
              description="Distinct products in the current list"
            />
          </section>

          {/* Monthly revenue chart */}
          <section className="sales-panel">
            <div className="sales-section-heading">
              <div>
                <h2>
                  <FiActivity size={18} />
                  Monthly sales performance
                </h2>
                <p>Revenue generated from sales over time.</p>
              </div>
            </div>

            {chartData.length > 0 ? (
              <div className="sales-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 12, right: 12, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="month_label"
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) =>
                        Number(value).toLocaleString("en-KE")
                      }
                    />
                    <Tooltip
                      formatter={(value) => [
                        formatCurrency(value),
                        "Revenue",
                      ]}
                    />
                    <Bar
                      dataKey="total_revenue"
                      name="Revenue"
                      fill="#16a36a"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="sales-chart-empty">
                <FiActivity size={28} />
                <p>No monthly sales analytics available yet.</p>
              </div>
            )}
          </section>

          {/* Filters */}
          <section className="sales-panel">
            <div className="sales-section-heading">
              <div>
                <h2>
                  <FiFilter size={18} />
                  Filter sales
                </h2>
                <p>Find sales using product, buyer, date or amount.</p>
              </div>

              <button
                type="button"
                className="sales-text-button"
                onClick={resetFilters}
              >
                Clear filters
              </button>
            </div>

            <div className="sales-filters-grid">
              <div className="sales-field">
                <label htmlFor="sales-filter-product">Product</label>
                <input
                  id="sales-filter-product"
                  name="product_description"
                  value={filters.product_description}
                  onChange={handleFilterChange}
                  placeholder="Search product"
                />
              </div>

              <div className="sales-field">
                <label htmlFor="sales-filter-buyer">Buyer</label>
                <input
                  id="sales-filter-buyer"
                  name="buyer_name"
                  value={filters.buyer_name}
                  onChange={handleFilterChange}
                  placeholder="Search buyer"
                />
              </div>

              <div className="sales-field">
                <label htmlFor="sales-filter-start">From date</label>
                <input
                  id="sales-filter-start"
                  type="date"
                  name="start_date"
                  value={filters.start_date}
                  onChange={handleFilterChange}
                />
              </div>

              <div className="sales-field">
                <label htmlFor="sales-filter-end">To date</label>
                <input
                  id="sales-filter-end"
                  type="date"
                  name="end_date"
                  value={filters.end_date}
                  onChange={handleFilterChange}
                />
              </div>

              <div className="sales-field">
                <label htmlFor="sales-filter-min">Minimum amount</label>
                <input
                  id="sales-filter-min"
                  type="number"
                  min="0"
                  step="0.01"
                  name="min_amount"
                  value={filters.min_amount}
                  onChange={handleFilterChange}
                  placeholder="0.00"
                />
              </div>

              <div className="sales-field">
                <label htmlFor="sales-filter-max">Maximum amount</label>
                <input
                  id="sales-filter-max"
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

          {/* Sales table */}
          <section className="sales-panel sales-history-panel">
            <div className="sales-section-heading">
              <div>
                <h2>Sales history</h2>
                <p>
                  {sales.length} sale record{sales.length === 1 ? "" : "s"}{" "}
                  found.
                </p>
              </div>

              <button
                type="button"
                className="sales-refresh-button"
                onClick={handleRefresh}
                disabled={loading}
              >
                <FiRefreshCw size={16} className={loading ? "sales-spin" : ""} />
                Refresh
              </button>
            </div>

            {loading ? (
              <div className="sales-loading">
                <span className="sales-loader" />
                <p>Loading sales records...</p>
              </div>
            ) : sales.length === 0 ? (
              <div className="sales-empty-state">
                <FiShoppingBag size={34} />
                <h3>No sales records found</h3>
                <p>
                  There are no sales matching your current filters.
                </p>

                {canManageSales && (
                  <button
                    type="button"
                    className="sales-primary-button"
                    onClick={openCreateForm}
                  >
                    <FiPlus size={17} />
                    Record your first sale
                  </button>
                )}
              </div>
            ) : (
              <div className="sales-table-wrapper">
                <table className="sales-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Buyer</th>
                      <th>Quantity</th>
                      <th>Unit price</th>
                      <th>Total amount</th>
                      <th>Sale date</th>
                      {isAdministrator && <th>Farm</th>}
                      <th>Animal</th>
                      {(canManageSales || canDeleteSales) && (
                        <th>Actions</th>
                      )}
                    </tr>
                  </thead>

                  <tbody>
                    {sales.map((sale) => (
                      <tr key={sale.sale_id}>
                        <td>
                          <div className="sales-product-cell">
                            <span className="sales-product-icon">
                              <FiPackage size={16} />
                            </span>
                            <strong>{sale.product_description}</strong>
                          </div>
                        </td>

                        <td>{sale.buyer_name || "Walk-in buyer"}</td>

                        <td>
                          {formatNumber(sale.quantity)} {sale.unit}
                        </td>

                        <td>{formatCurrency(sale.unit_price)}</td>

                        <td className="sales-amount-cell">
                          {formatCurrency(sale.total_amount)}
                        </td>

                        <td>
                          <span className="sales-date-cell">
                            <FiCalendar size={14} />
                            {formatDate(sale.sale_date)}
                          </span>
                        </td>

                        {isAdministrator && (
                          <td>
                            {getFarmName(sale.farm_id, sale.farm_name)}
                          </td>
                        )}

                        <td>
                          {sale.animal_tag
                            ? `${sale.animal_tag}${
                                sale.animal_name ? ` · ${sale.animal_name}` : ""
                              }`
                            : "—"}
                        </td>

                        {(canManageSales || canDeleteSales) && (
                          <td>
                            <div className="sales-action-buttons">
                              {canManageSales && (
                                <button
                                  type="button"
                                  className="sales-icon-button sales-edit-button"
                                  onClick={() => openEditForm(sale)}
                                  title="Edit sale"
                                  aria-label="Edit sale"
                                >
                                  <FiEdit2 size={16} />
                                </button>
                              )}

                              {canDeleteSales && (
                                <button
                                  type="button"
                                  className="sales-icon-button sales-delete-button"
                                  onClick={() => handleDelete(sale)}
                                  title="Delete sale"
                                  aria-label="Delete sale"
                                >
                                  <FiTrash2 size={16} />
                                </button>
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
        </div>
      </main>

      <MobileNavigation />

      {/* Create / edit sale modal */}
      {showForm && (
        <div
          className="sales-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <div
            className="sales-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sales-modal-title"
          >
            <div className="sales-modal-header">
              <div>
                <span className="sales-eyebrow">SALES MANAGEMENT</span>
                <h2 id="sales-modal-title">
                  {editingId ? "Edit Sale Record" : "Record a Sale"}
                </h2>
                <p>
                  Enter the details of the product or item sold.
                </p>
              </div>

              <button
                type="button"
                className="sales-modal-close"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
              >
                <FiX size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="sales-modal-body">
                {isAdministrator && !editingId && (
                  <div className="sales-field sales-full-field">
                    <label htmlFor="sale-farm">
                      Farm <span className="sales-required">*</span>
                    </label>

                    <select
                      id="sale-farm"
                      name="farm_id"
                      value={form.farm_id}
                      onChange={handleFormChange}
                      required
                    >
                      <option value="">Select a farm</option>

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

                <div className="sales-field sales-full-field">
                  <label htmlFor="sale-product">
                    Product / item sold{" "}
                    <span className="sales-required">*</span>
                  </label>

                  <input
                    id="sale-product"
                    name="product_description"
                    value={form.product_description}
                    onChange={handleFormChange}
                    maxLength={180}
                    placeholder="e.g. Fresh milk, maize, manure"
                    required
                  />
                </div>

                {!isAdministrator && (
                  <div className="sales-field sales-full-field">
                    <label htmlFor="sale-animal">Related animal (optional)</label>

                    <select
                      id="sale-animal"
                      name="animal_id"
                      value={form.animal_id}
                      onChange={handleFormChange}
                    >
                      <option value="">Not linked to an animal</option>

                      {animals.map((animal) => (
                        <option
                          key={animal.animal_id}
                          value={animal.animal_id}
                        >
                          {animal.tag_number || `Animal #${animal.animal_id}`}
                          {animal.name ? ` · ${animal.name}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="sales-form-grid">
                  <div className="sales-field">
                    <label htmlFor="sale-quantity">
                      Quantity <span className="sales-required">*</span>
                    </label>

                    <input
                      id="sale-quantity"
                      type="number"
                      name="quantity"
                      min="0.01"
                      max="99999999.99"
                      step="0.01"
                      value={form.quantity}
                      onChange={handleFormChange}
                      placeholder="e.g. 20"
                      required
                    />
                  </div>

                  <div className="sales-field">
                    <label htmlFor="sale-unit">
                      Unit <span className="sales-required">*</span>
                    </label>

                    <input
                      id="sale-unit"
                      name="unit"
                      value={form.unit}
                      onChange={handleFormChange}
                      maxLength={30}
                      placeholder="e.g. litres, kg, bags"
                      required
                    />
                  </div>

                  <div className="sales-field">
                    <label htmlFor="sale-unit-price">
                      Unit price (KSh){" "}
                      <span className="sales-required">*</span>
                    </label>

                    <input
                      id="sale-unit-price"
                      type="number"
                      name="unit_price"
                      min="0"
                      max="99999999.99"
                      step="0.01"
                      value={form.unit_price}
                      onChange={handleFormChange}
                      placeholder="e.g. 65"
                      required
                    />
                  </div>

                  <div className="sales-field">
                    <label htmlFor="sale-date">
                      Sale date <span className="sales-required">*</span>
                    </label>

                    <input
                      id="sale-date"
                      type="date"
                      name="sale_date"
                      value={form.sale_date}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                </div>

                <div className="sales-field sales-full-field">
                  <label htmlFor="sale-buyer">Buyer name (optional)</label>

                  <input
                    id="sale-buyer"
                    name="buyer_name"
                    value={form.buyer_name}
                    onChange={handleFormChange}
                    maxLength={150}
                    placeholder="Enter buyer's name"
                  />
                </div>

                <div className="sales-total-preview">
                  <span>Calculated total amount</span>
                  <strong>{formatCurrency(calculatedTotal)}</strong>
                  <small>
                    Quantity multiplied by unit price. The server calculates
                    and stores the final amount.
                  </small>
                </div>
              </div>

              <div className="sales-modal-footer">
                <button
                  type="button"
                  className="sales-secondary-button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="sales-primary-button"
                  disabled={saving}
                >
                  {saving ? (
                    "Saving..."
                  ) : (
                    <>
                      <FiPlus size={17} />
                      {editingId ? "Save Changes" : "Record Sale"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
