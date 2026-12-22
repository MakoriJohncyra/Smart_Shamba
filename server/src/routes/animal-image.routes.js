import express from "express";

import {
  uploadAnimalImageController,
  deleteAnimalImageController,
} from "../controllers/animal-image.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";
import { handleAnimalImageUpload } from "../middleware/upload.middleware.js";

const router = express.Router();

// All image operations require authentication
router.use(authenticateToken);

// Upload or replace an animal image
router.post(
  "/:id/image",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  handleAnimalImageUpload,
  uploadAnimalImageController
);

// Delete an animal image
router.delete(
  "/:id/image",
  allowRoles("ADMINISTRATOR", "FARM_OWNER", "FARM_MANAGER"),
  deleteAnimalImageController
);

export default router;