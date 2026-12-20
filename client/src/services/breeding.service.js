import api from "./api";

// Fetch breeding events with optional filters.
export const getBreedingEvents = async (filters = {}) => {
  const response = await api.get("/breeding", {
    params: filters,
  });

  return response.data.breeding_events || [];
};

// Fetch one breeding event.
export const getBreedingEventById = async (id) => {
  const response = await api.get(`/breeding/${id}`);

  return response.data.breeding_event;
};

// Fetch breeding dashboard summary.
export const getBreedingSummary = async (filters = {}) => {
  const response = await api.get("/breeding/summary", {
    params: filters,
  });

  return response.data;
};

// Create a breeding event.
export const createBreedingEvent = async (eventData) => {
  const response = await api.post("/breeding", eventData);

  return response.data;
};

// Update a breeding event.
export const updateBreedingEvent = async (id, eventData) => {
  const response = await api.put(`/breeding/${id}`, eventData);

  return response.data;
};

// Delete a breeding event.
export const deleteBreedingEvent = async (id) => {
  const response = await api.delete(`/breeding/${id}`);

  return response.data;
};