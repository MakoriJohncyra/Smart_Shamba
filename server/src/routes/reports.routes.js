import express from "express";

import {
  getFarmOverview,
  getAnimalPopulationReport,
  getMilkProductionReport,
  getFeedConsumptionReport,
  getHealthVaccinationReport,
} from "../controllers/reports.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All report endpoints require authentication
router.use(authenticateToken);

// Farm overview includes income, expenses, and sales revenue.
router.get(
  "/farm-overview",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  getFarmOverview,
);

// Animal population
router.get("/animal-population", getAnimalPopulationReport);

// Milk production
router.get("/milk-production", getMilkProductionReport);

// Feed consumption
router.get("/feed-consumption", getFeedConsumptionReport);

// Health and vaccination
router.get("/health-vaccination", getHealthVaccinationReport);

export default router;