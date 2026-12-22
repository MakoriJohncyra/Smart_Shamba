
import express from "express";

import {
  getAnimals,
  getAnimalById,
  getAnimalHistory,
  createAnimal,
  updateAnimal,
  deleteAnimal
} from "../controllers/animal.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All animal routes require authentication.
router.use(authenticateToken);

// Viewing animals: all authenticated farm users.
router.get("/", getAnimals);
router.get("/:id/history", getAnimalHistory);
router.get("/:id", getAnimalById);

// Registering animals: administrators, owners and managers.
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  createAnimal
);

// Updating animals: administrators, owners and managers.
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateAnimal
);

// Deactivating animals: administrators and farm owners.
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteAnimal
);

export default router;
