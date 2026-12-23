import express from "express";

import {
  exportFarmOverviewPDF,
  exportAnimalPopulationPDF,
  exportMilkProductionPDF,
  exportFeedConsumptionPDF,
  exportHealthVaccinationPDF,
} from "../controllers/pdf.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All PDF exports require authentication
router.use(authenticateToken);

router.get(
  "/farm-overview",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  exportFarmOverviewPDF,
);
router.get("/animal-population", exportAnimalPopulationPDF);
router.get("/milk-production", exportMilkProductionPDF);
router.get("/feed-consumption", exportFeedConsumptionPDF);
router.get("/health-vaccination", exportHealthVaccinationPDF);

export default router;