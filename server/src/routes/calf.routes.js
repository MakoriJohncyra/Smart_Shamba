import express from "express";

import {
  getCalves,
  getCalfById,
  createCalf,
  updateCalf,
  deleteCalf,
  recordCalfWeaning,
  recordCalfHerdEntry,
} from "../controllers/calf.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

router.use(authenticateToken);

// View calves
router.get("/", getCalves);
router.get("/:id", getCalfById);

// Register a calf and its linked animal
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  createCalf,
);

// Update birth and parent information
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateCalf,
);

// Record weaning
router.patch(
  "/:id/weaning",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  recordCalfWeaning,
);

// Record heifer entry into the main herd
router.patch(
  "/:id/herd-entry",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  recordCalfHerdEntry,
);

// Delete calf record
router.delete("/:id", allowRoles("ADMINISTRATOR", "FARM_OWNER"), deleteCalf);

export default router;
