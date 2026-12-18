import express from "express";

import {
  getVaccinationRecords,
  getVaccinationRecordById,
  createVaccinationRecord,
  updateVaccinationRecord,
  deleteVaccinationRecord,
} from "../controllers/vaccination.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All vaccination routes require authentication
router.use(authenticateToken);

// Read vaccination records
router.get("/", getVaccinationRecords);
router.get("/:id", getVaccinationRecordById);

// Create and update vaccination records
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "VET_OFFICER"),
  createVaccinationRecord
);

router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER", "VET_OFFICER"),
  updateVaccinationRecord
);

// Delete vaccination records
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteVaccinationRecord
);

export default router;