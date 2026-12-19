import {pool} from "../config/db.js";

// Get all users
export async function getAllUsers(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT
        user_id,
        farm_id,
        full_name,
        email,
        phone,
        role,
        is_active,
        created_at
       FROM "user"
       ORDER BY created_at DESC`
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      users: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

// Get user by ID
export async function getUserById(req, res, next) {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT
        user_id,
        farm_id,
        full_name,
        email,
        phone,
        role,
        is_active,
        created_at
       FROM "user"
       WHERE user_id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// Update user details
export async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const { full_name, email, phone, farm_id, role } = req.body;

    const result = await pool.query(
      `UPDATE "user"
       SET
         full_name = COALESCE($1, full_name),
         email = COALESCE($2, email),
         phone = COALESCE($3, phone),
         farm_id = COALESCE($4, farm_id),
         role = COALESCE($5, role),
         token_version = token_version + 1
       WHERE user_id = $6
       RETURNING
         user_id, farm_id, full_name, email,
         phone, role, is_active, created_at`,
      [full_name, email, phone, farm_id, role, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User updated successfully.",
      user: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// Activate or deactivate user
export async function updateUserStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    if (typeof is_active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "is_active must be true or false.",
      });
    }

    const result = await pool.query(
      `UPDATE "user"
       SET
         is_active = $1,
         token_version = token_version + 1
       WHERE user_id = $2
       RETURNING
         user_id, full_name, email, role, is_active`,
      [is_active, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User status updated successfully.",
      user: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}