import express from "express";

import {
  getMilkRecords,
  getMilkRecordById,
  createMilkRecord,
  updateMilkRecord,
  deleteMilkRecord,
  getMilkProductionSummary,
  getMilkProductionAnalytics,
} from "../controllers/milk.controller.js";
import { getMilkYieldAlerts } from "../controllers/milk-alert.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All milk production routes require authentication
router.use(authenticateToken);
// View milk production summary
router.get("/summary", getMilkProductionSummary);
router.get("/analytics", getMilkProductionAnalytics);
router.get("/alerts", getMilkYieldAlerts);

// Other milk records
router.get("/", getMilkRecords);
router.get("/:id", getMilkRecordById);

// Create milk records
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "FARM_WORKER"),
  createMilkRecord,
);

// Update milk records
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateMilkRecord,
);

// Delete milk records
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteMilkRecord,
);

export default router;
