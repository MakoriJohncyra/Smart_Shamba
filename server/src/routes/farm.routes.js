
import express from "express";

import {
  getFarms,
  getFarmById,
  createFarm,
  updateFarm,
  deleteFarm
} from "../controllers/farm.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All farm routes require authentication.
router.use(authenticateToken);

// View farms
router.get("/", getFarms);
router.get("/:id", getFarmById);

// Create farm
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  createFarm
);

// Update farm
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  updateFarm
);

// Delete farm - administrator only
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR"),
  deleteFarm
);

export default router;
