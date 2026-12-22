import express from "express";

import {
  getGrowthRecords,
  getGrowthRecordById,
  createGrowthRecord,
  updateGrowthRecord,
  deleteGrowthRecord,
} from "../controllers/growth.controller.js";
import {
  getGrowthTargets,
  createGrowthTarget,
  updateGrowthTarget,
  deleteGrowthTarget,
} from "../controllers/growth-target.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All growth routes require authentication
router.use(authenticateToken);

// Growth targets
router.get("/targets", getGrowthTargets);
router.post(
  "/targets",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "VET_OFFICER"),
  createGrowthTarget,
);
router.put(
  "/targets/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "VET_OFFICER"),
  updateGrowthTarget,
);
router.delete(
  "/targets/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteGrowthTarget,
);

// Retrieve growth records
router.get("/", getGrowthRecords);
router.get("/:id", getGrowthRecordById);

// Create a growth record
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "VET_OFFICER"),
  createGrowthRecord
);

// Update a growth record
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "VET_OFFICER"),
  updateGrowthRecord
);

// Delete a growth record
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteGrowthRecord
);

export default router;