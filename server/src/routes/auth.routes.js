import express from "express";

import {
  register,
  login,
  getCurrentUser
} from "../controllers/auth.controller.js";

import {
  registerValidation,
  loginValidation
} from "../validators/auth.validator.js";

import { validate } from "../middleware/validate.middleware.js";
import {authenticateToken} from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";
const router = express.Router();

router.post("/register", registerValidation, validate, register);
router.post("/login", loginValidation, validate, login);
router.get("/me", authenticateToken, getCurrentUser);
router.get(
  "/admin-test",
  authenticateToken,
  allowRoles("ADMINISTRATOR"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Welcome, Administrator! You have access to this resource."
    });
  }
);
router.get(
  "/role-test",
  authenticateToken,
  allowRoles(
    "ADMINISTRATOR",
    "FARM_OWNER",
    "FARM_MANAGER",
    "FARM_WORKER",
    "VET_OFFICER"
  ),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Role authorization successful",
      role: req.user.role
    });
  }
);

export default router;