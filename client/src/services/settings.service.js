import api from "./api";

// Update the currently authenticated user's profile.
export const updateProfile = async (profileData) => {
  const response = await api.put("/auth/profile", profileData);
  return response.data;
};

// Update the currently authenticated user's password.
export const changePassword = async (passwordData) => {
  const response = await api.put("/auth/change-password", passwordData);
  return response.data;
};

// Update an assigned farm's details.
export const updateFarmDetails = async (farmId, farmData) => {
  const response = await api.put(`/farms/${farmId}`, farmData);
  return response.data;
};
