import express from "express";

import {
  register,
  login,
  getCurrentUser,
  logout,
  updatePassword,
  updateProfile,
  googleAuth,
  forgotPassword,
  resetPassword,
  acceptInvitation,
} from "../controllers/auth.controller.js";

import {
  registerValidation,
  loginValidation,
  changePasswordValidation,
  updateProfileValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
} from "../validators/auth.validator.js";

import { acceptInvitationValidation } from "../validators/staff.validator.js";

import { validate } from "../middleware/validate.middleware.js";
import { authenticateToken } from "../middleware/auth.middleware.js";

const router = express.Router();

// Registration and authentication
router.post("/register", registerValidation, validate, register);
router.post("/login", loginValidation, validate, login);
router.post("/google", googleAuth);

// Password recovery
router.post(
  "/forgot-password",
  forgotPasswordValidation,
  validate,
  forgotPassword,
);

router.post(
  "/reset-password",
  resetPasswordValidation,
  validate,
  resetPassword,
);

// Authenticated account routes
router.get("/me", authenticateToken, getCurrentUser);
router.post("/logout", authenticateToken, logout);

router.put(
  "/profile",
  authenticateToken,
  updateProfileValidation,
  validate,
  updateProfile,
);

router.put(
  "/change-password",
  authenticateToken,
  changePasswordValidation,
  validate,
  updatePassword,
);

// Staff invitation acceptance
router.post(
  "/accept-invitation",
  acceptInvitationValidation,
  validate,
  acceptInvitation,
);

export default router;
