import api from "./api";

function cleanFilters(filters = {}) {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined,
    ),
  );
}

export async function getSales(filters = {}) {
  const response = await api.get("/sales", {
    params: cleanFilters(filters),
  });
  return response.data;
}

export async function getSaleById(id) {
  const response = await api.get(`/sales/${id}`);
  return response.data.sale;
}

export async function getSalesSummary(filters = {}) {
  const response = await api.get("/sales/summary", {
    params: cleanFilters(filters),
  });
  return response.data;
}

export async function getSalesAnalytics(filters = {}) {
  const response = await api.get("/sales/analytics", {
    params: cleanFilters(filters),
  });
  return response.data;
}

export async function createSale(data) {
  const response = await api.post("/sales", data);
  return response.data;
}

export async function updateSale(id, data) {
  const response = await api.put(`/sales/${id}`, data);
  return response.data;
}

export async function deleteSale(id) {
  const response = await api.delete(`/sales/${id}`);
  return response.data;
}
