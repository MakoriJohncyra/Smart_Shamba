import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";
import {
  calculateGrowthTargetProgress,
  toDateString,
} from "../services/decision-support.service.js";

function isValidId(value) {
  return /^\d+$/.test(String(value)) && Number(value) > 0;
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function validateTarget(body, startingWeight) {
  if (
    !Number.isFinite(Number(body.target_weight_kg)) ||
    Number(body.target_weight_kg) <= 0 ||
    Number(body.target_weight_kg) > 9999999.99 ||
    !/^\d+(\.\d{1,2})?$/.test(String(body.target_weight_kg))
  ) {
    return "Target weight must be greater than zero with at most two decimal places";
  }
  if (Number(body.target_weight_kg) <= Number(startingWeight)) {
    return "Target weight must be greater than the starting weight";
  }
  if (!isValidDate(body.target_date)) {
    return "Target date must use YYYY-MM-DD format";
  }
  if (body.notes !== undefined && body.notes !== null && typeof body.notes !== "string") {
    return "Notes must be text";
  }
  return null;
}

export async function getGrowthTargets(req, res, next) {
  try {
    const { role, farm_id } = req.user;
    const { animal_id } = req.query;
    if (animal_id && !isValidId(animal_id)) {
      return res.status(400).json({ success: false, message: "Invalid animal ID" });
    }
    if (role !== "ADMINISTRATOR" && !farm_id) {
      return res.status(403).json({ success: false, message: "You are not assigned to a farm" });
    }

    const conditions = [];
    const values = [];
    if (role !== "ADMINISTRATOR") {
      values.push(farm_id);
      conditions.push(`gt.farm_id = $${values.length}`);
    }
    if (animal_id) {
      values.push(animal_id);
      conditions.push(`gt.animal_id = $${values.length}`);
    }

    const result = await pool.query(
      `SELECT
         gt.*,
         a.tag_number,
         a.name AS animal_name,
         a.status AS animal_status,
         f.farm_name,
         current.weight_kg AS current_weight_kg,
         current.measured_on AS current_measured_on,
         u.full_name AS created_by_name
       FROM growth_target gt
       JOIN animal a ON a.animal_id = gt.animal_id
       JOIN farm f ON f.farm_id = gt.farm_id
       LEFT JOIN "user" u ON u.user_id = gt.created_by
       LEFT JOIN LATERAL (
         SELECT gr.weight_kg, gr.measured_on
         FROM growth_record gr
         WHERE gr.animal_id = gt.animal_id AND gr.weight_kg IS NOT NULL
         ORDER BY gr.measured_on DESC, gr.growth_record_id DESC
         LIMIT 1
       ) current ON TRUE
       ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY gt.target_date, gt.growth_target_id DESC`,
      values,
    );

    const asOf = toDateString();
    const targets = result.rows.map((target) => ({
      ...target,
      comparison: calculateGrowthTargetProgress(
        target,
        target.current_weight_kg,
        asOf,
      ),
    }));

    return res.status(200).json({
      success: true,
      count: targets.length,
      achieved_count: targets.filter(
        (target) => target.comparison.status === "ACHIEVED",
      ).length,
      overdue_count: targets.filter(
        (target) => target.comparison.status === "OVERDUE",
      ).length,
      targets,
    });
  } catch (error) {
    next(error);
  }
}

export async function createGrowthTarget(req, res, next) {
  try {
    const { animal_id, target_weight_kg, target_date, notes } = req.body;
    if (!isValidId(animal_id)) {
      return res.status(400).json({ success: false, message: "Select a valid animal" });
    }

    const animalResult = await pool.query(
      `SELECT
         a.animal_id, a.farm_id, a.status,
         latest.weight_kg AS starting_weight_kg,
         latest.measured_on AS starting_measured_on
       FROM animal a
       LEFT JOIN LATERAL (
         SELECT gr.weight_kg, gr.measured_on
         FROM growth_record gr
         WHERE gr.animal_id = a.animal_id AND gr.weight_kg IS NOT NULL
         ORDER BY gr.measured_on DESC, gr.growth_record_id DESC
         LIMIT 1
       ) latest ON TRUE
       WHERE a.animal_id = $1`,
      [animal_id],
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Animal not found" });
    }
    const animal = animalResult.rows[0];
    if (
      req.user.role !== "ADMINISTRATOR" &&
      (!req.user.farm_id || Number(animal.farm_id) !== Number(req.user.farm_id))
    ) {
      return res.status(403).json({ success: false, message: "You cannot set a target for an animal outside your farm" });
    }
    if (animal.status !== "ACTIVE") {
      return res.status(400).json({ success: false, message: "Cannot set a growth target for an inactive animal" });
    }
    if (animal.starting_weight_kg === null) {
      return res.status(400).json({
        success: false,
        message: "Record a weight measurement before setting a growth target",
      });
    }

    const validationError = validateTarget(req.body, animal.starting_weight_kg);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const result = await pool.query(
      `INSERT INTO growth_target (
         farm_id, animal_id, starting_weight_kg, starting_measured_on,
         target_weight_kg, target_date, notes, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        animal.farm_id,
        animal_id,
        animal.starting_weight_kg,
        animal.starting_measured_on,
        Number(target_weight_kg),
        target_date,
        notes?.trim() || null,
        req.user.user_id,
      ],
    );

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "GROWTH_TARGET_CREATED",
      entity_name: "growth_target",
      entity_id: result.rows[0].growth_target_id,
      details: {
        animal_id,
        starting_weight_kg: animal.starting_weight_kg,
        target_weight_kg: Number(target_weight_kg),
        target_date,
      },
      ip_address: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: "Growth target set successfully",
      target: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This animal already has a growth target. Edit the existing target instead.",
      });
    }
    next(error);
  }
}

export async function updateGrowthTarget(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid growth target ID" });
    }
    const existingResult = await pool.query(
      "SELECT * FROM growth_target WHERE growth_target_id = $1",
      [id],
    );
    if (existingResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Growth target not found" });
    }
    const existing = existingResult.rows[0];
    if (
      req.user.role !== "ADMINISTRATOR" &&
      (!req.user.farm_id || Number(existing.farm_id) !== Number(req.user.farm_id))
    ) {
      return res.status(403).json({ success: false, message: "You cannot update this growth target" });
    }

    const validationError = validateTarget(req.body, existing.starting_weight_kg);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const result = await pool.query(
      `UPDATE growth_target
       SET target_weight_kg = $1, target_date = $2, notes = $3, updated_at = NOW()
       WHERE growth_target_id = $4
       RETURNING *`,
      [
        Number(req.body.target_weight_kg),
        req.body.target_date,
        req.body.notes?.trim() || null,
        id,
      ],
    );

    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "GROWTH_TARGET_UPDATED",
      entity_name: "growth_target",
      entity_id: id,
      details: { previous: existing, updated: result.rows[0] },
      ip_address: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: "Growth target updated successfully",
      target: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteGrowthTarget(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid growth target ID" });
    }
    const values = [id];
    let query = "DELETE FROM growth_target WHERE growth_target_id = $1";
    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({ success: false, message: "You are not assigned to a farm" });
      }
      values.push(req.user.farm_id);
      query += " AND farm_id = $2";
    }
    query += " RETURNING *";

    const result = await pool.query(query, values);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Growth target not found" });
    }
    await logAudit({
      user_id: req.user.user_id,
      farm_id: result.rows[0].farm_id,
      action: "GROWTH_TARGET_DELETED",
      entity_name: "growth_target",
      entity_id: id,
      details: {
        animal_id: result.rows[0].animal_id,
        target_weight_kg: result.rows[0].target_weight_kg,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({ success: true, message: "Growth target deleted successfully" });
  } catch (error) {
    next(error);
  }
}
