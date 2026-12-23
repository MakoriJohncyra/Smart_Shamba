import express from "express";

import {
  getSales,
  getSaleById,
  createSale,
  updateSale,
  deleteSale,
  getSalesSummary,
  getSalesAnalytics,
} from "../controllers/sales.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// Sales contain financial data and are restricted to farm management.
router.use(authenticateToken);
router.use(allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"));

// Read operations
router.get("/summary", getSalesSummary);
router.get("/analytics", getSalesAnalytics);
router.get("/", getSales);
router.get("/:id", getSaleById);

// Create and update sales
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  createSale
);

router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateSale
);

// Delete sales
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteSale
);

export default router;