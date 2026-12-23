import api from "./api";

function cleanFilters(filters = {}) {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined,
    ),
  );
}

// Fetch notifications with optional filters and pagination.
export async function getNotifications(filters = {}) {
  const response = await api.get("/notifications", {
    params: cleanFilters(filters),
  });

  return response.data;
}

// Fetch one notification by ID.
export async function getNotificationById(id) {
  const response = await api.get(`/notifications/${id}`);

  return response.data.notification;
}

// Get the current user's unread notification count.
export async function getUnreadNotificationCount(params = {}) {
  const response = await api.get("/notifications/unread-count", {
    params: cleanFilters(params),
  });

  return response.data.unread_count;
}

// Get total, unread, and read counts from the same scope.
export async function getNotificationStats(params = {}) {
  const response = await api.get("/notifications/stats", {
    params: cleanFilters(params),
  });

  return response.data;
}

// Create a notification.
export async function createNotification(data) {
  const response = await api.post("/notifications", data);

  return response.data;
}

// Mark one notification as read.
export async function markNotificationAsRead(id) {
  const response = await api.patch(`/notifications/${id}/read`);

  return response.data;
}

// Mark all notifications as read.
export async function markAllNotificationsAsRead(data = {}) {
  const response = await api.patch("/notifications/mark-all-read", data);

  return response.data;
}

// Delete a notification.
export async function deleteNotification(id) {
  const response = await api.delete(`/notifications/${id}`);

  return response.data;
}
