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



export default router;