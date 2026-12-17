import express from "express";

import {
  getFeedRecords,
  getFeedRecordById,
  createFeedRecord,
  updateFeedRecord,
  deleteFeedRecord,
  getFeedSummary,
} from "../controllers/feed.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All feed routes require authentication
router.use(authenticateToken);

// View feed summary
router.get("/summary", getFeedSummary);

// View feed records
router.get("/", getFeedRecords);
router.get("/:id", getFeedRecordById);

// Create feed records
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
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
