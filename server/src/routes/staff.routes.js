import express from "express";

import {
  cancelInvitation,
  createStaffInvitation,
  getStaff,
  resendInvitation,
  updateRole,
  updateStatus,
} from "../controllers/staff.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { allowRoles } from "../middleware/role.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

import {
  inviteStaffValidation,
  staffRoleValidation,
  staffStatusValidation,
} from "../validators/staff.validator.js";

const router = express.Router();

router.use(authenticateToken);
router.use(
  allowRoles("ADMINISTRATOR", "FARM_OWNER"),
);

router.get("/", getStaff);

router.post(
  "/invitations",
  inviteStaffValidation,
  validate,
  createStaffInvitation,
);

router.post(
  "/:id/resend-invitation",
  resendInvitation,
);

router.delete(
  "/:id/invitation",
  cancelInvitation,
);

router.patch(
  "/:id/role",
  staffRoleValidation,
  validate,
  updateRole,
);

router.patch(
  "/:id/status",
  staffStatusValidation,
  validate,
  updateStatus,
);

export default router;