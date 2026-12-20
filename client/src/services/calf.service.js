import api from "./api";

// Fetch calves belonging to the authenticated user's farm.
export const getCalves = async (filters = {}) => {
  const response = await api.get("/calves", {
    params: filters,
  });

  return response.data.calves || [];
};

// Fetch one calf.
export const getCalfById = async (id) => {
  const response = await api.get(`/calves/${id}`);
  return response.data.calf;
};

// Register a calf and its linked animal.
export const createCalf = async (calfData) => {
  const response = await api.post("/calves", calfData);
  return response.data;
};

// Update calf birth and parent information.
export const updateCalf = async (id, calfData) => {
  const response = await api.put(`/calves/${id}`, calfData);
  return response.data;
};

// Record weaning.
export const recordCalfWeaning = async (id, weaningData) => {
  const response = await api.patch(`/calves/${id}/weaning`, weaningData);

  return response.data;
};

// Record heifer entry into the main herd.
export const recordCalfHerdEntry = async (id, entryData) => {
  const response = await api.patch(`/calves/${id}/herd-entry`, entryData);

  return response.data;
};

// Delete a calf record.
export const deleteCalf = async (id) => {
  const response = await api.delete(`/calves/${id}`);
  return response.data;
};
