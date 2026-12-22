
import api from "./api";

// Fetch feed records with optional filters.
export const getFeedRecords = async (filters = {}) => {
  const response = await api.get("/feed", {
    params: filters,
  });

  return response.data.data || [];
};

// Fetch one feed record.
export const getFeedRecordById = async (recordId) => {
  const response = await api.get(`/feed/${recordId}`);
  return response.data.data;
};

// Create a feed record.
export const createFeedRecord = async (recordData) => {
  const response = await api.post("/feed", recordData);
  return response.data;
};

// Update a feed record.
export const updateFeedRecord = async (recordId, recordData) => {
  const response = await api.put(`/feed/${recordId}`, recordData);
  return response.data;
};

// Delete a feed record.
export const deleteFeedRecord = async (recordId) => {
  const response = await api.delete(`/feed/${recordId}`);
  return response.data;
};

// Fetch feed consumption summary.
export const getFeedSummary = async (filters = {}) => {
  const response = await api.get("/feed/summary", {
    params: filters,
  });

  return response.data;
};

export const getFeedingSchedules = async (filters = {}) => {
  const response = await api.get("/feed/schedules", { params: filters });
  return response.data;
};

export const createFeedingSchedule = async (data) => {
  const response = await api.post("/feed/schedules", data);
  return response.data;
};

export const updateFeedingSchedule = async (scheduleId, data) => {
  const response = await api.put(`/feed/schedules/${scheduleId}`, data);
  return response.data;
};

export const deleteFeedingSchedule = async (scheduleId) => {
  const response = await api.delete(`/feed/schedules/${scheduleId}`);
  return response.data;
};
