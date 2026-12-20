import api from "./api";

// Register a new Farm Owner.
export const registerUser = async (userData) => {
  const response = await api.post("/auth/register", userData);
  return response.data;
};

// Login.
export const loginUser = async (credentials) => {
  const response = await api.post("/auth/login", credentials);

  if (response.data.token) {
    sessionStorage.setItem(
      "smart_shamba_token",
      response.data.token,
    );
  }

  return response.data;
};

// Retrieve authenticated user.
export const getCurrentUser = async () => {
  const response = await api.get("/auth/me");
  return response.data;
};

// Logout.
export const logoutUser = async () => {
  try {
    await api.post("/auth/logout");
  } finally {
    sessionStorage.removeItem("smart_shamba_token");
  }
};

// Create farm.
export const createFarm = async (farmData) => {
  const response = await api.post("/farms", farmData);
  return response.data;
};
export const requestPasswordReset = async (email) => {
  const response = await api.post("/auth/forgot-password", { email });
  return response.data;
};

export const resetPassword = async ({ token, newPassword }) => {
  const response = await api.post("/auth/reset-password", {
    token,
    newPassword,
  });

  return response.data;
};

export const acceptStaffInvitation = async ({
  token,
  password,
}) => {
  const response = await api.post("/auth/accept-invitation", {
    token,
    password,
  });

  return response.data;
};