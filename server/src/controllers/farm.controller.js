
import { pool } from "../config/db.js";

// GET /api/v1/farms
// Administrators see all farms; other users see their assigned farm.
export async function getFarms(req, res, next) {
  try {
    const isAdmin = req.user.role === "ADMINISTRATOR";

    const result = await pool.query(
      isAdmin
        ? `SELECT * FROM farm ORDER BY created_at DESC`
        : `SELECT * FROM farm
           WHERE farm_id = $1
           ORDER BY created_at DESC`,
      isAdmin ? [] : [req.user.farm_id]
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      farms: result.rows
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/v1/farms/:id
export async function getFarmById(req, res, next) {
  try {
    const { id } = req.params;
    const isAdmin = req.user.role === "ADMINISTRATOR";

    const result = await pool.query(
      isAdmin
        ? `SELECT * FROM farm WHERE farm_id = $1`
        : `SELECT * FROM farm
           WHERE farm_id = $1 AND farm_id = $2`,
      isAdmin ? [id] : [id, req.user.farm_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Farm not found or access denied"
      });
    }

    return res.status(200).json({
      success: true,
      farm: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/v1/farms
export async function createFarm(req, res, next) {
  const client = await pool.connect();

  try {
    const { farm_name, location, contact_phone } = req.body;

    if (!farm_name || !farm_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Farm name is required"
      });
    }

    await client.query("BEGIN");

    // Lock the user's row to prevent duplicate farm creation.
    const userResult = await client.query(
      `SELECT user_id, farm_id, role, is_active
       FROM "user"
       WHERE user_id = $1
       FOR UPDATE`,
      [req.user.user_id]
    );

    const currentUser = userResult.rows[0];

    if (!currentUser || !currentUser.is_active) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "Your account is unavailable"
      });
    }

    if (
      currentUser.role === "FARM_OWNER" &&
      currentUser.farm_id !== null
    ) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "You already have an assigned farm"
      });
    }

    const farmResult = await client.query(
      `INSERT INTO farm (farm_name, location, contact_phone)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [
        farm_name.trim(),
        location || null,
        contact_phone || null
      ]
    );

    const farm = farmResult.rows[0];

    // Associate a farm owner with the newly created farm.
    // Administrator-created farms remain unassigned.
    if (currentUser.role === "FARM_OWNER") {
      await client.query(
        `UPDATE "user"
         SET farm_id = $1
         WHERE user_id = $2`,
        [farm.farm_id, currentUser.user_id]
      );
    }

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: "Farm created successfully",
      farm
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
}

// PUT /api/v1/farms/:id
export async function updateFarm(req, res, next) {
  try {
    const { id } = req.params;
    const { farm_name, location, contact_phone } = req.body;

    if (!farm_name || !farm_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Farm name is required"
      });
    }

    const isAdmin = req.user.role === "ADMINISTRATOR";

    const result = await pool.query(
      isAdmin
        ? `UPDATE farm
           SET farm_name = $1, location = $2, contact_phone = $3
           WHERE farm_id = $4
           RETURNING *`
        : `UPDATE farm
           SET farm_name = $1, location = $2, contact_phone = $3
           WHERE farm_id = $4 AND farm_id = $5
           RETURNING *`,
      isAdmin
        ? [farm_name.trim(), location || null, contact_phone || null, id]
        : [
            farm_name.trim(),
            location || null,
            contact_phone || null,
            id,
            req.user.farm_id
          ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Farm not found or access denied"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Farm updated successfully",
      farm: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/v1/farms/:id
// Administrator only.
export async function deleteFarm(req, res, next) {
  try {
    const result = await pool.query(
      `DELETE FROM farm
       WHERE farm_id = $1
       RETURNING farm_id`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Farm not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Farm deleted successfully"
    });
  } catch (error) {
    next(error);
  }
}
