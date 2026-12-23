import express from "express";

import {
  getFinancialTransactions,
  getFinancialTransactionById,
  createFinancialTransaction,
  updateFinancialTransaction,
  deleteFinancialTransaction,
  getFinancialSummary,
  getFinancialAnalytics,
} from "../controllers/finance.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// Financial data is restricted to farm management on both reads and writes.
router.use(authenticateToken);
router.use(allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"));

// Financial summaries and analytics
router.get("/summary", getFinancialSummary);
router.get("/analytics", getFinancialAnalytics);

// Retrieve transactions
router.get("/", getFinancialTransactions);
router.get("/:id", getFinancialTransactionById);

// Create transaction
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  createFinancialTransaction
);

// Update transaction
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateFinancialTransaction
);

// Delete transaction
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteFinancialTransaction
);

export default router;