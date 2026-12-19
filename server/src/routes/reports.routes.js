import express from "express";

import {
  getFarmOverview,
  getAnimalPopulationReport,
  getMilkProductionReport,
  getFeedConsumptionReport,
  getHealthVaccinationReport,
} from "../controllers/reports.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";

const router = express.Router();

// All report endpoints require authentication
router.use(authenticateToken);

// Farm overview
router.get("/farm-overview", getFarmOverview);

// Animal population
router.get("/animal-population", getAnimalPopulationReport);

// Milk production
router.get("/milk-production", getMilkProductionReport);

// Feed consumption
router.get("/feed-consumption", getFeedConsumptionReport);

// Health and vaccination
router.get("/health-vaccination", getHealthVaccinationReport);

export default router;