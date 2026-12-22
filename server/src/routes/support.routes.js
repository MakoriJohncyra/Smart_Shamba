import express from "express";

import { submitSupportRequest } from "../controllers/support.controller.js";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { supportRequestValidation } from "../validators/support.validator.js";

const router = express.Router();

router.use(authenticateToken);

router.post(
  "/",
  supportRequestValidation,
  validate,
  submitSupportRequest,
);

export default router;