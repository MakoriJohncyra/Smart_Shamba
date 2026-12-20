import { body } from "express-validator";

const staffRoles = [
  "FARM_MANAGER",
  "FARM_WORKER",
  "VET_OFFICER",
];

export const inviteStaffValidation = [
  body("full_name")
    .trim()
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 2, max: 150 })
    .withMessage("Full name must be between 2 and 150 characters"),

  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Enter a valid email address")
    .normalizeEmail(),

  body("phone")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ min: 7, max: 30 })
    .withMessage("Phone number must be between 7 and 30 characters"),

  body("role")
    .isIn(staffRoles)
    .withMessage("Invalid staff role"),

  body("farm_id")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Invalid farm ID"),
];

export const staffRoleValidation = [
  body("role")
    .isIn(staffRoles)
    .withMessage("Invalid staff role"),
];

export const staffStatusValidation = [
  body("is_active")
    .isBoolean()
    .withMessage("is_active must be true or false")
    .toBoolean(),
];

export const acceptInvitationValidation = [
  body("token")
    .isString()
    .trim()
    .matches(/^[a-f0-9]{64}$/i)
    .withMessage("A valid invitation token is required"),

  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters")
    .matches(/[A-Z]/)
    .withMessage("Password must contain an uppercase letter")
    .matches(/[a-z]/)
    .withMessage("Password must contain a lowercase letter")
    .matches(/[0-9]/)
    .withMessage("Password must contain a number"),
];