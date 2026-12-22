import api from "./api";

function cleanFilters(filters = {}) {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined,
    ),
  );
}

export async function getFinancialTransactions(filters = {}) {
  const response = await api.get("/finance", {
    params: cleanFilters(filters),
  });

  return response.data;
}

export async function getFinancialSummary(filters = {}) {
  const response = await api.get("/finance/summary", {
    params: cleanFilters(filters),
  });

  return response.data;
}

export async function getFinancialAnalytics(filters = {}) {
  const response = await api.get("/finance/analytics", {
    params: cleanFilters(filters),
  });

  return response.data;
}

export async function createFinancialTransaction(data) {
  const response = await api.post("/finance", data);

  return response.data;
}

export async function updateFinancialTransaction(id, data) {
  const response = await api.put(`/finance/${id}`, data);

  return response.data;
}

export async function deleteFinancialTransaction(id) {
  const response = await api.delete(`/finance/${id}`);

  return response.data;
}
