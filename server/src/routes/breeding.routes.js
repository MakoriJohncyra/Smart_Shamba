
import express from "express";

import {
  getBreedingEvents,
  getBreedingEventById,
  getBreedingSummary,
  createBreedingEvent,
  updateBreedingEvent,
  deleteBreedingEvent,
} from "../controllers/breeding.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All breeding routes require authentication
router.use(authenticateToken);

// View breeding events
router.get("/", getBreedingEvents);

// View breeding summary
router.get("/summary", getBreedingSummary);

// View a single breeding event
router.get("/:id", getBreedingEventById);

// Create breeding events
router.post(
  "/",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  createBreedingEvent,
);

// Update breeding events
router.put(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  updateBreedingEvent,
);

// Delete breeding events
router.delete(
  "/:id",
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
  deleteBreedingEvent,
);

export default router;
