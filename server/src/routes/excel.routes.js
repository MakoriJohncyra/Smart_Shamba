import express from "express";

import {
  exportFarmOverviewExcel,
  exportAnimalPopulationExcel,
  exportMilkProductionExcel,
  exportFeedConsumptionExcel,
  exportHealthVaccinationExcel,
} from "../controllers/excel.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/farm-overview", exportFarmOverviewExcel);
router.get("/animal-population", exportAnimalPopulationExcel);
router.get("/milk-production", exportMilkProductionExcel);
router.get("/feed-consumption", exportFeedConsumptionExcel);
router.get("/health-vaccination", exportHealthVaccinationExcel);

export default router;