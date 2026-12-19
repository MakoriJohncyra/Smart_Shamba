import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";

export async function getGrowthRecords(req, res, next) {
  try {
    const {
      animal_id,
      start_date,
      end_date,
      min_weight,
      max_weight,
    } = req.query;

    const conditions = [];
    const values = [];
    let index = 1;

    // Restrict non-administrators to their assigned farm
    if (req.user.role !== "ADMINISTRATOR") {
      conditions.push(`a.farm_id = $${index++}`);
      values.push(req.user.farm_id);
    }

    if (animal_id) {
      if (!/^\d+$/.test(animal_id)) {
        return res.status(400).json({
          message: "Invalid animal ID.",
        });
      }

      conditions.push(`gr.animal_id = $${index++}`);
      values.push(animal_id);
    }

    const isValidDate = (date) => {
      if (!date) return true;
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(start_date) || !isValidDate(end_date)) {
      return res.status(400).json({
        message: "Invalid date filter.",
      });
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    if (start_date) {
      conditions.push(`gr.measured_on >= $${index++}`);
      values.push(start_date);
    }

    if (end_date) {
      conditions.push(`gr.measured_on <= $${index++}`);
      values.push(end_date);
    }

    const isValidMeasurement = (value) =>
      value !== undefined &&
      value !== null &&
      value !== "" &&
      Number.isFinite(Number(value)) &&
      Number(value) > 0 &&
      /^\d{1,7}(\.\d{1,2})?$/.test(String(value));

    if (min_weight !== undefined) {
      if (!isValidMeasurement(min_weight)) {
        return res.status(400).json({
          message: "Invalid minimum weight.",
        });
      }

      conditions.push(`gr.weight_kg >= $${index++}`);
      values.push(min_weight);
    }

    if (max_weight !== undefined) {
      if (!isValidMeasurement(max_weight)) {
        return res.status(400).json({
          message: "Invalid maximum weight.",
        });
      }

      conditions.push(`gr.weight_kg <= $${index++}`);
      values.push(max_weight);
    }

    if (
      min_weight !== undefined &&
      max_weight !== undefined &&
      Number(min_weight) > Number(max_weight)
    ) {
      return res.status(400).json({
        message: "Minimum weight cannot exceed maximum weight.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const result = await pool.query(
      `SELECT
        gr.growth_record_id,
        gr.animal_id,
        a.tag_number,
        a.name AS animal_name,
        a.breed,
        gr.measured_on,
        gr.weight_kg,
        gr.height_cm,
        gr.notes
       FROM growth_record gr
       JOIN animal a ON gr.animal_id = a.animal_id
       ${whereClause}
       ORDER BY gr.measured_on DESC, gr.growth_record_id DESC`,
      values
    );

    res.status(200).json({
      count: result.rows.length,
      growth_records: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getGrowthRecordById(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid growth record ID.",
      });
    }

    const values = [id];
    let farmCondition = "";

    if (req.user.role !== "ADMINISTRATOR") {
      farmCondition = "AND a.farm_id = $2";
      values.push(req.user.farm_id);
    }

    const result = await pool.query(
      `SELECT
        gr.growth_record_id,
        gr.animal_id,
        a.tag_number,
        a.name AS animal_name,
        a.breed,
        gr.measured_on,
        gr.weight_kg,
        gr.height_cm,
        gr.notes
       FROM growth_record gr
       JOIN animal a ON gr.animal_id = a.animal_id
       WHERE gr.growth_record_id = $1
       ${farmCondition}`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Growth record not found.",
      });
    }

    res.status(200).json({
      growth_record: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}
export async function createGrowthRecord(req, res, next) {
  try {
    const {
      animal_id,
      measured_on,
      weight_kg,
      height_cm,
      notes,
    } = req.body;

    if (!animal_id || !/^\d+$/.test(String(animal_id))) {
      return res.status(400).json({
        message: "A valid animal ID is required.",
      });
    }

    const isValidDate = (date) => {
      if (!date) return true;

      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(measured_on)) {
      return res.status(400).json({
        message: "Invalid measurement date.",
      });
    }

    const finalMeasuredOn = measured_on ||
      new Date().toISOString().slice(0, 10);

    const isValidMeasurement = (value) =>
      value !== undefined &&
      value !== null &&
      value !== "" &&
      Number.isFinite(Number(value)) &&
      Number(value) > 0 &&
      /^\d{1,7}(\.\d{1,2})?$/.test(String(value));

    if (weight_kg !== undefined && weight_kg !== null &&
        !isValidMeasurement(weight_kg)) {
      return res.status(400).json({
        message: "Weight must be a positive number with up to two decimal places.",
      });
    }

    if (height_cm !== undefined && height_cm !== null &&
        !isValidMeasurement(height_cm)) {
      return res.status(400).json({
        message: "Height must be a positive number with up to two decimal places.",
      });
    }

    if (
      (weight_kg === undefined || weight_kg === null) &&
      (height_cm === undefined || height_cm === null)
    ) {
      return res.status(400).json({
        message: "At least weight or height must be provided.",
      });
    }

    if (notes !== undefined && notes !== null &&
        typeof notes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    const animalResult = await pool.query(
      `SELECT animal_id, farm_id, tag_number, name, status
       FROM animal
       WHERE animal_id = $1`,
      [animal_id]
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        message: "Animal not found.",
      });
    }

    const animal = animalResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(animal.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot record growth for this animal.",
      });
    }

    if (animal.status !== "ACTIVE") {
      return res.status(400).json({
        message: "Growth records can only be created for active animals.",
      });
    }

    const result = await pool.query(
      `INSERT INTO growth_record (
        animal_id,
        measured_on,
        weight_kg,
        height_cm,
        notes
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *`,
      [
        animal_id,
        finalMeasuredOn,
        weight_kg ?? null,
        height_cm ?? null,
        notes?.trim() || null,
      ]
    );

    const growthRecord = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "GROWTH_RECORD_CREATED",
      entity_name: "growth_record",
      entity_id: growthRecord.growth_record_id,
      details: {
        animal_id: growthRecord.animal_id,
        measured_on: growthRecord.measured_on,
        weight_kg: growthRecord.weight_kg,
        height_cm: growthRecord.height_cm,
      },
      ip_address: req.ip,
    });

    res.status(201).json({
      message: "Growth record created successfully.",
      growth_record: growthRecord,
    });
  } catch (error) {
    next(error);
  }
}
export async function updateGrowthRecord(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid growth record ID.",
      });
    }

    const existingResult = await pool.query(
      `SELECT gr.*, a.farm_id
       FROM growth_record gr
       JOIN animal a ON gr.animal_id = a.animal_id
       WHERE gr.growth_record_id = $1`,
      [id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        message: "Growth record not found.",
      });
    }

    const existing = existingResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(existing.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot update this growth record.",
      });
    }

    const {
      animal_id,
      measured_on,
      weight_kg,
      height_cm,
      notes,
    } = req.body;

    const isValidDate = (date) => {
      if (date === null || date === undefined || date === "") return true;

      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    const finalMeasuredOn = measured_on === undefined
      ? String(existing.measured_on).slice(0, 10)
      : measured_on;

    if (!isValidDate(finalMeasuredOn) || !finalMeasuredOn) {
      return res.status(400).json({
        message: "Invalid measurement date.",
      });
    }

    const isValidMeasurement = (value) =>
      value !== undefined &&
      value !== null &&
      value !== "" &&
      Number.isFinite(Number(value)) &&
      Number(value) > 0 &&
      /^\d{1,7}(\.\d{1,2})?$/.test(String(value));

    const finalWeight = weight_kg === undefined
      ? existing.weight_kg
      : weight_kg === null || weight_kg === ""
        ? null
        : weight_kg;

    const finalHeight = height_cm === undefined
      ? existing.height_cm
      : height_cm === null || height_cm === ""
        ? null
        : height_cm;

    if (finalWeight !== null && !isValidMeasurement(finalWeight)) {
      return res.status(400).json({
        message: "Weight must be a positive number with up to two decimal places.",
      });
    }

    if (finalHeight !== null && !isValidMeasurement(finalHeight)) {
      return res.status(400).json({
        message: "Height must be a positive number with up to two decimal places.",
      });
    }

    if (finalWeight === null && finalHeight === null) {
      return res.status(400).json({
        message: "At least weight or height must be provided.",
      });
    }

    const finalNotes = notes === undefined
      ? existing.notes
      : notes?.trim() || null;

    if (finalNotes !== null && typeof finalNotes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    const finalAnimalId = animal_id === undefined
      ? existing.animal_id
      : animal_id;

    if (!/^\d+$/.test(String(finalAnimalId))) {
      return res.status(400).json({
        message: "Invalid animal ID.",
      });
    }

    const animalResult = await pool.query(
      `SELECT animal_id, farm_id, status
       FROM animal
       WHERE animal_id = $1`,
      [finalAnimalId]
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        message: "Animal not found.",
      });
    }

    const animal = animalResult.rows[0];

    if (Number(animal.farm_id) !== Number(existing.farm_id)) {
      return res.status(400).json({
        message: "The growth record cannot be moved to another farm.",
      });
    }

    if (animal.status !== "ACTIVE") {
      return res.status(400).json({
        message: "Growth records can only be assigned to active animals.",
      });
    }

    const result = await pool.query(
      `UPDATE growth_record
       SET animal_id = $1,
           measured_on = $2,
           weight_kg = $3,
           height_cm = $4,
           notes = $5
       WHERE growth_record_id = $6
       RETURNING *`,
      [
        finalAnimalId,
        finalMeasuredOn,
        finalWeight,
        finalHeight,
        finalNotes,
        id,
      ]
    );

    const updated = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "GROWTH_RECORD_UPDATED",
      entity_name: "growth_record",
      entity_id: id,
      details: {
        previous: {
          animal_id: existing.animal_id,
          measured_on: existing.measured_on,
          weight_kg: existing.weight_kg,
          height_cm: existing.height_cm,
        },
        updated: {
          animal_id: updated.animal_id,
          measured_on: updated.measured_on,
          weight_kg: updated.weight_kg,
          height_cm: updated.height_cm,
        },
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Growth record updated successfully.",
      growth_record: updated,
    });
  } catch (error) {
    next(error);
  }
}export async function deleteGrowthRecord(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid growth record ID.",
      });
    }

    const result = await pool.query(
      `DELETE FROM growth_record gr
       USING animal a
       WHERE gr.growth_record_id = $1
         AND gr.animal_id = a.animal_id
         AND (
           $2 = 'ADMINISTRATOR'
           OR a.farm_id = $3
         )
       RETURNING gr.*, a.farm_id`,
      [id, req.user.role, req.user.farm_id ?? null]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Growth record not found or you do not have permission to delete it.",
      });
    }

    const deleted = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: deleted.farm_id,
      action: "GROWTH_RECORD_DELETED",
      entity_name: "growth_record",
      entity_id: id,
      details: {
        animal_id: deleted.animal_id,
        measured_on: deleted.measured_on,
        weight_kg: deleted.weight_kg,
        height_cm: deleted.height_cm,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({
      message: "Growth record deleted successfully.",
      growth_record: deleted,
    });
  } catch (error) {
    next(error);
  }
}