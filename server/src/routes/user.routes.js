import express from "express";

import {
  getAllUsers,
  getUserById,
  updateUser,
  updateUserStatus,
} from "../controllers/user.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";

const router = express.Router();

router.use(authenticateToken);

// All user management operations are administrator-only
router.use(allowRoles("ADMINISTRATOR"));

router.get("/", getAllUsers);
router.get("/:id", getUserById);
router.put("/:id", updateUser);
router.patch("/:id/status", updateUserStatus);

export default router;