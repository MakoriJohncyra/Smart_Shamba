import jwt from "jsonwebtoken";
import { pool } from "../config/db.js";

export async function authenticateToken(req, res, next) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  let decoded;

  // 1. Verify the JWT
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }

  // 2. Validate required token claims
  if (!decoded.user_id || !Number.isInteger(decoded.token_version)) {
    return res.status(401).json({
      success: false,
      message: "Invalid authentication token",
    });
  }

  try {
    // 3. Retrieve current user information
    const result = await pool.query(
      `SELECT
         user_id,
         full_name,
         email,
         phone,
         role,
         farm_id,
         is_active,
         token_version
       FROM "user"
       WHERE user_id = $1`,
      [decoded.user_id],
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    const user = result.rows[0];

    // 4. Check account status
    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: "Your account has been deactivated",
      });
    }

    // 5. Check token version
    if (decoded.token_version !== user.token_version) {
      return res.status(401).json({
        success: false,
        message: "Session expired. Please log in again.",
      });
    }

    // 6. Attach current user information
    req.user = {
      user_id: user.user_id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      farm_id: user.farm_id,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function allowRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission",
      });
    }

    next();
  };
}
