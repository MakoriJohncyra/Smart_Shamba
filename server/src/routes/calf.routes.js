import express from "express";

import {
  getCalves,
  getCalfById,
  createCalf,
  updateCalf,
  deleteCalf,
} from "../controllers/calf.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All calf routes require authentication
router.use(authenticateToken);

// View calf records
router.get("/", getCalves);
router.get("/:id", getCalfById);

// Register a calf
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  createCalf,
);

// Update calf details
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateCalf,
);

// Delete a calf record
router.delete("/:id", allowRoles("ADMINISTRATOR", "FARM_OWNER"), deleteCalf);

export default router;
