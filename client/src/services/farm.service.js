
import api from "./api";

// Fetch farms accessible to the authenticated user.
export const getFarms = async () => {
  const response = await api.get("/farms");
  return response.data.farms || [];
};

// Fetch a single farm.
export const getFarmById = async (farmId) => {
  const response = await api.get(`/farms/${farmId}`);
  return response.data.farm;
};
