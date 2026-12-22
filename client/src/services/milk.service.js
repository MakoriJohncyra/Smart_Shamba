
import api from "./api";

// Fetch milk records with optional filters.
export const getMilkRecords = async (filters = {}) => {
  const response = await api.get("/milk", {
    params: filters,
  });

  return response.data.data || [];
};

// Fetch one milk record.
export const getMilkRecordById = async (recordId) => {
  const response = await api.get(`/milk/${recordId}`);
  return response.data.data;
};

// Create a milk record.
export const createMilkRecord = async (recordData) => {
  const response = await api.post("/milk", recordData);
  return response.data;
};

// Update a milk record.
export const updateMilkRecord = async (recordId, recordData) => {
  const response = await api.put(`/milk/${recordId}`, recordData);
  return response.data;
};

// Delete a milk record.
export const deleteMilkRecord = async (recordId) => {
  const response = await api.delete(`/milk/${recordId}`);
  return response.data;
};

// Fetch milk production summary.
export const getMilkSummary = async (filters = {}) => {
  const response = await api.get("/milk/summary", {
    params: filters,
  });

  return response.data;
};

// Fetch milk production analytics.
export const getMilkAnalytics = async (filters = {}) => {
  const response = await api.get("/milk/analytics", {
    params: filters,
  });

  return response.data;
};

// Fetch animals whose recent average yield has dropped significantly.
export const getMilkYieldAlerts = async (filters = {}) => {
  const response = await api.get("/milk/alerts", { params: filters });
  return response.data;
};
