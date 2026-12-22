import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";
import { getNextFeedingDate } from "../services/decision-support.service.js";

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

function isValidTime(value) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(String(value));
}

function validateSchedulePayload(body) {
  const feedType = typeof body.feed_type === "string" ? body.feed_type.trim() : "";
  const unit = typeof body.unit === "string" ? body.unit.trim() : "";
  const frequency = body.frequency;
  const startDate = body.start_date;
  const endDate = body.end_date || null;
  const dayOfWeek = frequency === "WEEKLY" ? Number(body.day_of_week) : null;

  if (!feedType || feedType.length > 120 || !unit || unit.length > 30) {
    return { error: "Valid feed type and unit are required" };
  }
  if (
    !Number.isFinite(Number(body.quantity)) ||
    Number(body.quantity) <= 0 ||
    Number(body.quantity) > 99999999.99 ||
    !/^\d+(\.\d{1,2})?$/.test(String(body.quantity))
  ) {
    return { error: "Quantity must be greater than zero with at most two decimal places" };
  }
  if (!["DAILY", "WEEKLY"].includes(frequency)) {
    return { error: "Frequency must be DAILY or WEEKLY" };
  }
  if (
    frequency === "WEEKLY" &&
    (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6)
  ) {
    return { error: "Select a valid day for a weekly schedule" };
  }
  if (!isValidTime(body.feeding_time)) {
    return { error: "Enter a valid feeding time" };
  }
  if (!isValidDate(startDate) || (endDate && !isValidDate(endDate))) {
    return { error: "Schedule dates must use YYYY-MM-DD format" };
  }
  if (endDate && endDate < startDate) {
    return { error: "End date cannot be earlier than start date" };
  }
  if (body.notes !== undefined && body.notes !== null && typeof body.notes !== "string") {
    return { error: "Notes must be text" };
  }

  return {
    value: {
      feed_type: feedType,
      quantity: Number(body.quantity),
      unit,
      frequency,
      day_of_week: dayOfWeek,
      feeding_time: String(body.feeding_time).slice(0, 8),
      start_date: startDate,
      end_date: endDate,
      is_active: body.is_active !== false,
      notes: body.notes?.trim() || null,
    },
  };
}

async function validateAnimal(animalId, farmId) {
  if (animalId === undefined || animalId === null || animalId === "") {
    return { animalId: null };
  }
  if (!isValidId(animalId)) return { error: "Invalid animal ID", status: 400 };

  const result = await pool.query(
    "SELECT animal_id, farm_id, status FROM animal WHERE animal_id = $1",
    [animalId],
  );
  if (result.rows.length === 0) return { error: "Animal not found", status: 404 };
  if (Number(result.rows[0].farm_id) !== Number(farmId)) {
    return { error: "Animal does not belong to the selected farm", status: 403 };
  }
  if (result.rows[0].status !== "ACTIVE") {
    return { error: "Cannot schedule feed for an inactive animal", status: 400 };
  }
  return { animalId: Number(animalId) };
}

export async function getFeedingSchedules(req, res, next) {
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
      conditions.push(`fs.farm_id = $${values.length}`);
    }
    if (animal_id) {
      values.push(animal_id);
      conditions.push(`fs.animal_id = $${values.length}`);
    }

    const result = await pool.query(
      `SELECT
         fs.*,
         f.farm_name,
         a.tag_number,
         a.name AS animal_name,
         u.full_name AS created_by_name
       FROM feeding_schedule fs
       JOIN farm f ON f.farm_id = fs.farm_id
       LEFT JOIN animal a ON a.animal_id = fs.animal_id
       LEFT JOIN "user" u ON u.user_id = fs.created_by
       ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY fs.is_active DESC, fs.feeding_time, fs.schedule_id DESC`,
      values,
    );

    const schedules = result.rows.map((schedule) => ({
      ...schedule,
      next_feeding_date: getNextFeedingDate(schedule),
    }));

    return res.status(200).json({
      success: true,
      count: schedules.length,
      active_count: schedules.filter((schedule) => schedule.is_active).length,
      schedules,
    });
  } catch (error) {
    next(error);
  }
}

export async function createFeedingSchedule(req, res, next) {
  try {
    const { role, farm_id: userFarmId, user_id } = req.user;
    const targetFarmId = role === "ADMINISTRATOR" ? req.body.farm_id : userFarmId;
    if (!isValidId(targetFarmId)) {
      return res.status(400).json({
        success: false,
        message: role === "ADMINISTRATOR" ? "Select a valid farm" : "You are not assigned to a farm",
      });
    }

    const validation = validateSchedulePayload(req.body);
    if (validation.error) {
      return res.status(400).json({ success: false, message: validation.error });
    }
    const animalValidation = await validateAnimal(req.body.animal_id, targetFarmId);
    if (animalValidation.error) {
      return res.status(animalValidation.status).json({ success: false, message: animalValidation.error });
    }

    const farmResult = await pool.query("SELECT farm_id FROM farm WHERE farm_id = $1", [targetFarmId]);
    if (farmResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Farm not found" });
    }

    const schedule = validation.value;
    const result = await pool.query(
      `INSERT INTO feeding_schedule (
         farm_id, animal_id, feed_type, quantity, unit, frequency,
         day_of_week, feeding_time, start_date, end_date, is_active,
         notes, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        targetFarmId,
        animalValidation.animalId,
        schedule.feed_type,
        schedule.quantity,
        schedule.unit,
        schedule.frequency,
        schedule.day_of_week,
        schedule.feeding_time,
        schedule.start_date,
        schedule.end_date,
        schedule.is_active,
        schedule.notes,
        user_id,
      ],
    );

    await logAudit({
      user_id,
      farm_id: targetFarmId,
      action: "FEEDING_SCHEDULE_CREATED",
      entity_name: "feeding_schedule",
      entity_id: result.rows[0].schedule_id,
      details: { ...schedule, animal_id: animalValidation.animalId },
      ip_address: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: "Feeding schedule created successfully",
      schedule: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

export async function updateFeedingSchedule(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid schedule ID" });
    }

    const existingResult = await pool.query(
      "SELECT * FROM feeding_schedule WHERE schedule_id = $1",
      [id],
    );
    if (existingResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Feeding schedule not found" });
    }
    const existing = existingResult.rows[0];
    if (
      req.user.role !== "ADMINISTRATOR" &&
      (!req.user.farm_id || Number(existing.farm_id) !== Number(req.user.farm_id))
    ) {
      return res.status(403).json({ success: false, message: "You cannot update this feeding schedule" });
    }

    const validation = validateSchedulePayload({
      ...req.body,
      start_date: req.body.start_date ??
        String(existing.start_date).slice(0, 10),
    });
    if (validation.error) {
      return res.status(400).json({ success: false, message: validation.error });
    }

    const schedule = validation.value;
    const result = await pool.query(
      `UPDATE feeding_schedule SET
         feed_type = $1, quantity = $2, unit = $3, frequency = $4,
         day_of_week = $5, feeding_time = $6, start_date = $7,
         end_date = $8, is_active = $9, notes = $10, updated_at = NOW()
       WHERE schedule_id = $11
       RETURNING *`,
      [
        schedule.feed_type,
        schedule.quantity,
        schedule.unit,
        schedule.frequency,
        schedule.day_of_week,
        schedule.feeding_time,
        schedule.start_date,
        schedule.end_date,
        schedule.is_active,
        schedule.notes,
        id,
      ],
    );

    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "FEEDING_SCHEDULE_UPDATED",
      entity_name: "feeding_schedule",
      entity_id: id,
      details: { previous: existing, updated: result.rows[0] },
      ip_address: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: "Feeding schedule updated successfully",
      schedule: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteFeedingSchedule(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid schedule ID" });
    }
    const values = [id];
    let query = "DELETE FROM feeding_schedule WHERE schedule_id = $1";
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
      return res.status(404).json({ success: false, message: "Feeding schedule not found" });
    }
    await logAudit({
      user_id: req.user.user_id,
      farm_id: result.rows[0].farm_id,
      action: "FEEDING_SCHEDULE_DELETED",
      entity_name: "feeding_schedule",
      entity_id: id,
      details: { feed_type: result.rows[0].feed_type, animal_id: result.rows[0].animal_id },
      ip_address: req.ip,
    });

    return res.status(200).json({ success: true, message: "Feeding schedule deleted successfully" });
  } catch (error) {
    next(error);
  }
}
