import express from "express";

import {
  register,
  login,
  getCurrentUser,
  logout,
  updatePassword,
  googleAuth,
} from "../controllers/auth.controller.js";

import {
  registerValidation,
  loginValidation,
  changePasswordValidation,
} from "../validators/auth.validator.js";

import { validate } from "../middleware/validate.middleware.js";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";
const router = express.Router();

router.post("/register", registerValidation, validate, register);
router.post("/login", loginValidation, validate, login);
router.get("/me", authenticateToken, getCurrentUser);
router.post("/logout", authenticateToken, logout);
router.post("/google",googleAuth);
router.put(
  "/change-password",
  authenticateToken,
  changePasswordValidation,
  validate,
  updatePassword,
);

export default router;
