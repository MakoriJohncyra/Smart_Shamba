import express from "express";

import {
  getHealthRecords,
  getHealthRecordById,
  createHealthRecord,
  updateHealthRecord,
  deleteHealthRecord,
} from "../controllers/health.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All health routes require authentication
router.use(authenticateToken);

// Read health records
router.get("/", getHealthRecords);
router.get("/:id", getHealthRecordById);

// Create and update health records
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "VET_OFFICER"),
  createHealthRecord,
);

router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "VET_OFFICER"),
  updateHealthRecord,
);

// Delete health records
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteHealthRecord,
);

export default router;
