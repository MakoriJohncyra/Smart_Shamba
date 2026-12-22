import { body } from "express-validator";

export const supportRequestValidation = [
  body("category")
    .isIn([
      "ACCOUNT_ACCESS",
      "STAFF_MANAGEMENT",
      "FARM_OPERATIONS",
      "REPORTS",
      "TECHNICAL_ISSUE",
      "OTHER",
    ])
    .withMessage("Select a valid support category"),

  body("subject")
    .trim()
    .notEmpty()
    .withMessage("Subject is required")
    .isLength({ min: 3, max: 150 })
    .withMessage("Subject must be between 3 and 150 characters"),

  body("message")
    .trim()
    .notEmpty()
    .withMessage("Message is required")
    .isLength({ min: 10, max: 5000 })
    .withMessage("Message must be between 10 and 5000 characters"),
];