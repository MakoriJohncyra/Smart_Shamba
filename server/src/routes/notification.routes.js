
import express from "express";

import {
  getNotifications,
  getNotificationById,
  createNotification,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadNotificationCount,
  getNotificationStats,
  deleteNotification,
} from "../controllers/notification.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All notification routes require authentication
router.use(authenticateToken);

// Read operations
router.get("/unread-count", getUnreadNotificationCount);
router.get("/stats", getNotificationStats);
router.get("/", getNotifications);
router.get("/:id", getNotificationById);

// Create notification
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  createNotification
);

// Mark notifications as read
router.patch("/mark-all-read", markAllNotificationsAsRead);
router.patch("/:id/read", markNotificationAsRead);

// Delete notification
router.delete("/:id", deleteNotification);

export default router;
