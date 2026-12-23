import express from "express";

import {
  getFeedRecords,
  getFeedRecordById,
  createFeedRecord,
  updateFeedRecord,
  deleteFeedRecord,
  getFeedSummary,
} from "../controllers/feed.controller.js";
import {
  getFeedingSchedules,
  createFeedingSchedule,
  updateFeedingSchedule,
  deleteFeedingSchedule,
} from "../controllers/feeding-schedule.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All feed routes require authentication
router.use(authenticateToken);

// View feed summary
router.get("/summary", getFeedSummary);

// Feeding schedules
router.get("/schedules", getFeedingSchedules);
router.post(
  "/schedules",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  createFeedingSchedule,
);
router.put(
  "/schedules/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateFeedingSchedule,
);
router.delete(
  "/schedules/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteFeedingSchedule,
);

// View feed records
router.get("/", getFeedRecords);
router.get("/:id", getFeedRecordById);

// Create feed records
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "FARM_WORKER"),
  createFeedRecord,
);

// Update feed records
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateFeedRecord,
);

// Delete feed records
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteFeedRecord,
);

export default router;
