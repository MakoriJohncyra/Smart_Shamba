import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

// Attach authentication token to requests.
api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem("smart_shamba_token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error),
);
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || "";
    const method = error.config?.method?.toLowerCase();
    const isAuthRequest = requestUrl.startsWith("/auth/");

    if (status === 401) {
      sessionStorage.removeItem("smart_shamba_token");
    }

    if (
      status === 403 &&
      !isAuthRequest &&
      window.location.pathname !== "/unauthorized"
    ) {
      window.location.replace("/unauthorized");
      return;
    }

    if (
      status >= 500 &&
      method === "get" &&
      window.location.pathname !== "/server-error"
    ) {
      window.location.replace("/server-error");
      return;
    }

    return Promise.reject(error);
  },
);

export default api;

