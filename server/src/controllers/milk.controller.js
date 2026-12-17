import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";
function isValidProductionDate(date) {
  if (!date) return true;

  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const parsed = new Date(`${date}T00:00:00Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

// GET all milk records
export async function getMilkRecords(req, res, next) {
  try {
    const { role, farm_id } = req.user;
    const { animal_id, start_date, end_date, session } = req.query;

    const validDate = (date) => {
      if (!date) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;

      const parsed = new Date(`${date}T00:00:00Z`);

      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
      );
    };

    if (!validDate(start_date) || !validDate(end_date)) {
      return res.status(400).json({
        success: false,
        message: "Dates must use YYYY-MM-DD format",
      });
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date",
      });
    }

    if (animal_id && (!/^\d+$/.test(animal_id) || Number(animal_id) <= 0)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID",
      });
    }

    if (session && !["MORNING", "EVENING", "OTHER"].includes(session)) {
      return res.status(400).json({
        success: false,
        message: "Invalid production session",
      });
    }

    const conditions = [];
    const values = [];

    const addCondition = (condition, value) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    if (role !== "ADMINISTRATOR") {
      if (!farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm",
        });
      }

      addCondition("a.farm_id = ?", farm_id);
    }

    if (animal_id) {
      addCondition("m.animal_id = ?", animal_id);
    }

    if (start_date) {
      addCondition("m.record_date >= ?", start_date);
    }

    if (end_date) {
      addCondition("m.record_date <= ?", end_date);
    }

    if (session) {
      addCondition("m.session = ?", session);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const query = `
      SELECT
        m.*,
        a.tag_number,
        a.name AS animal_name,
        u.full_name AS recorded_by_name
      FROM milk_record m
      JOIN animal a ON m.animal_id = a.animal_id
      LEFT JOIN "user" u ON m.recorded_by = u.user_id
      ${whereClause}
      ORDER BY m.record_date DESC, m.milk_record_id DESC
    `;

    const result = await pool.query(query, values);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      filters: {
        animal_id: animal_id || null,
        start_date: start_date || null,
        end_date: end_date || null,
        session: session || null,
      },
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

// GET a single milk record
export async function getMilkRecordById(req, res, next) {
  try {
    const { id } = req.params;
    const { role, farm_id } = req.user;

    const values = [id];

    let query = `
      SELECT
        m.*,
        a.tag_number,
        a.name AS animal_name,
        a.farm_id,
        u.full_name AS recorded_by_name
      FROM milk_record m
      JOIN animal a ON m.animal_id = a.animal_id
      LEFT JOIN "user" u ON m.recorded_by = u.user_id
      WHERE m.milk_record_id = $1
    `;

    if (role !== "ADMINISTRATOR") {
      if (!farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm",
        });
      }

      query += " AND a.farm_id = $2";
      values.push(farm_id);
    }

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Milk record not found",
      });
    }

    res.status(200).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// CREATE a milk record
export async function createMilkRecord(req, res, next) {
  try {
    const { animal_id, record_date, session, quantity_litres, notes } =
      req.body;
    const { user_id, role, farm_id } = req.user;

    if (!animal_id || quantity_litres === undefined) {
      return res.status(400).json({
        success: false,
        message: "Animal ID and milk quantity are required",
      });
    }
    if (!isValidProductionDate(record_date)) {
      return res.status(400).json({
        success: false,
        message: "Invalid production date. Use YYYY-MM-DD format",
      });
    }
    if (
      !Number.isFinite(Number(quantity_litres)) ||
      Number(quantity_litres) <= 0 ||
      Number(quantity_litres) > 99999999.99 ||
      !/^\d+(\.\d{1,2})?$/.test(String(quantity_litres))
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Quantity must be greater than zero, have at most two decimal places, and not exceed 99,999,999.99 litres",
      });
    }

    if (session && !["MORNING", "EVENING", "OTHER"].includes(session)) {
      return res.status(400).json({
        success: false,
        message: "Session must be MORNING, EVENING or OTHER",
      });
    }

    const animalResult = await pool.query(
      "SELECT animal_id, farm_id, status FROM animal WHERE animal_id = $1",
      [animal_id],
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found",
      });
    }
    if (animalResult.rows[0].status !== "ACTIVE") {
      return res.status(400).json({
        success: false,
        message: "Cannot record milk production for an inactive animal",
      });
    }
    const animal = animalResult.rows[0];

    if (
      role !== "ADMINISTRATOR" &&
      Number(animal.farm_id) !== Number(farm_id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot record milk for an animal outside your farm",
      });
    }

    const result = await pool.query(
      `INSERT INTO milk_record
        (animal_id, recorded_by, record_date, session, quantity_litres, notes)
       VALUES ($1, $2, COALESCE($3, CURRENT_DATE), $4, $5, $6)
       RETURNING *`,
      [
        animal_id,
        user_id,
        record_date || null,
        session || null,
        quantity_litres,
        notes || null,
      ],
    );
    await logAudit({
      user_id,
      farm_id: req.user.farm_id,
      action: "MILK_RECORD_CREATED",
      entity_name: "milk_record",
      entity_id: result.rows[0].milk_record_id,
      details: {
        animal_id,
        record_date: result.rows[0].record_date,
        session: result.rows[0].session,
        quantity_litres: result.rows[0].quantity_litres,
      },
      ip_address: req.ip,
    });
    res.status(201).json({
      success: true,
      message: "Milk production recorded successfully",
      data: result.rows[0],
    });
  } catch (error) {
    if (
      error.code === "23505" &&
      error.constraint === "unique_animal_milk_session"
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A milk record already exists for this animal, date and session",
      });
    }

    next(error);
  }
}

// UPDATE a milk record
export async function updateMilkRecord(req, res, next) {
  try {
    const { id } = req.params;
    const { role, farm_id } = req.user;
    const { animal_id, record_date, session, quantity_litres, notes } =
      req.body;

    const existingResult = await pool.query(
      `SELECT m.*, a.farm_id
       FROM milk_record m
       JOIN animal a ON m.animal_id = a.animal_id
       WHERE m.milk_record_id = $1`,
      [id],
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Milk record not found",
      });
    }

    const existing = existingResult.rows[0];

    if (
      role !== "ADMINISTRATOR" &&
      Number(existing.farm_id) !== Number(farm_id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot update this milk record",
      });
    }
    // Validate production date
    if (record_date !== undefined && !isValidProductionDate(record_date)) {
      return res.status(400).json({
        success: false,
        message: "Invalid production date. Use YYYY-MM-DD format",
      });
    }

    const newAnimalId = animal_id ?? existing.animal_id;

    if (animal_id !== undefined) {
      const animalResult = await pool.query(
        "SELECT farm_id FROM animal WHERE animal_id = $1",
        [newAnimalId],
      );

      if (
        animalResult.rows.length === 0 ||
        (role !== "ADMINISTRATOR" &&
          Number(animalResult.rows[0].farm_id) !== Number(farm_id))
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid animal for this farm",
        });
      }
    }

    const newQuantity = quantity_litres ?? existing.quantity_litres;

    if (
      !Number.isFinite(Number(newQuantity)) ||
      Number(newQuantity) <= 0 ||
      Number(newQuantity) > 99999999.99 ||
      !/^\d+(\.\d{1,2})?$/.test(String(newQuantity))
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Quantity must be greater than zero, have at most two decimal places, and not exceed 99,999,999.99 litres",
      });
    }

    const newSession = session ?? existing.session;

    if (newSession && !["MORNING", "EVENING", "OTHER"].includes(newSession)) {
      return res.status(400).json({
        success: false,
        message: "Invalid milk production session",
      });
    }

    const result = await pool.query(
      `UPDATE milk_record
       SET animal_id = $1,
           record_date = $2,
           session = $3,
           quantity_litres = $4,
           notes = $5
       WHERE milk_record_id = $6
       RETURNING *`,
      [
        newAnimalId,
        record_date ?? existing.record_date,
        newSession,
        newQuantity,
        notes ?? existing.notes,
        id,
      ],
    );
    await logAudit({
      user_id: req.user.user_id,
      farm_id: req.user.farm_id,
      action: "MILK_RECORD_UPDATED",
      entity_name: "milk_record",
      entity_id: result.rows[0].milk_record_id,
      details: {
        previous: {
          animal_id: existing.animal_id,
          record_date: existing.record_date,
          session: existing.session,
          quantity_litres: existing.quantity_litres,
          notes: existing.notes,
        },
        updated: {
          animal_id: result.rows[0].animal_id,
          record_date: result.rows[0].record_date,
          session: result.rows[0].session,
          quantity_litres: result.rows[0].quantity_litres,
          notes: result.rows[0].notes,
        },
      },
      ip_address: req.ip,
    });
    res.status(200).json({
      success: true,
      message: "Milk record updated successfully",
      data: result.rows[0],
    });
  } catch (error) {
    if (
      error.code === "23505" &&
      error.constraint === "unique_animal_milk_session"
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A milk record already exists for this animal, date and session",
      });
    }

    next(error);
  }
}

// DELETE a milk record
export async function deleteMilkRecord(req, res, next) {
  try {
    const { id } = req.params;
    const { role, farm_id } = req.user;

    let query = "DELETE FROM milk_record WHERE milk_record_id = $1";
    const values = [id];

    if (role !== "ADMINISTRATOR") {
      if (!farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm",
        });
      }

      query += `
        AND animal_id IN (
          SELECT animal_id FROM animal WHERE farm_id = $2
        )
      `;
      values.push(farm_id);
    }

    query += " RETURNING milk_record_id";

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Milk record not found",
      });
    }
    await logAudit({
      user_id: req.user.user_id,
      farm_id: req.user.farm_id,
      action: "MILK_RECORD_DELETED",
      entity_name: "milk_record",
      entity_id: result.rows[0].milk_record_id,
      details: {
        deleted_by: req.user.user_id,
      },
      ip_address: req.ip,
    });
    res.status(200).json({
      success: true,
      message: "Milk record deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}

// GET milk production summary
export async function getMilkProductionSummary(req, res, next) {
  try {
    const { role, farm_id } = req.user;
    const { start_date, end_date } = req.query;

    // Validate date format
    const isValidDate = (date) => {
      if (!date) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;

      const parsed = new Date(`${date}T00:00:00Z`);

      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
      );
    };

    if (!isValidDate(start_date) || !isValidDate(end_date)) {
      return res.status(400).json({
        success: false,
        message: "Dates must use the YYYY-MM-DD format",
      });
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date",
      });
    }

    if (role !== "ADMINISTRATOR" && !farm_id) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to a farm",
      });
    }

    const values = [start_date || null, end_date || null];

    let farmCondition = "";

    if (role !== "ADMINISTRATOR") {
      values.push(farm_id);
      farmCondition = `AND a.farm_id = $3`;
    }

    const filter = `
      WHERE ($1::date IS NULL OR m.record_date >= $1::date)
      AND ($2::date IS NULL OR m.record_date <= $2::date)
      ${farmCondition}
    `;

    // Overall production summary
    const overallQuery = `
      SELECT
        COALESCE(SUM(m.quantity_litres), 0) AS total_litres,
        COUNT(m.milk_record_id) AS total_records,
        COUNT(DISTINCT m.animal_id) AS animals_producing
      FROM milk_record m
      JOIN animal a ON m.animal_id = a.animal_id
      ${filter}
    `;

    // Production grouped by animal
    const animalQuery = `
      SELECT
        a.animal_id,
        a.tag_number,
        a.name AS animal_name,
        COALESCE(SUM(m.quantity_litres), 0) AS total_litres,
        COUNT(m.milk_record_id) AS total_records
      FROM milk_record m
      JOIN animal a ON m.animal_id = a.animal_id
      ${filter}
      GROUP BY a.animal_id, a.tag_number, a.name
      ORDER BY total_litres DESC
    `;

    // Production grouped by date
    const dailyQuery = `
      SELECT
        m.record_date,
        COALESCE(SUM(m.quantity_litres), 0) AS total_litres,
        COUNT(m.milk_record_id) AS total_records
      FROM milk_record m
      JOIN animal a ON m.animal_id = a.animal_id
      ${filter}
      GROUP BY m.record_date
      ORDER BY m.record_date ASC
    `;

    const [overall, animals, daily] = await Promise.all([
      pool.query(overallQuery, values),
      pool.query(animalQuery, values),
      pool.query(dailyQuery, values),
    ]);

    res.status(200).json({
      success: true,
      filters: {
        start_date: start_date || null,
        end_date: end_date || null,
      },
      summary: overall.rows[0],
      production_by_animal: animals.rows,
      daily_production: daily.rows,
    });
  } catch (error) {
    next(error);
  }
}

// GET milk production analytics
export async function getMilkProductionAnalytics(req, res, next) {
  try {
    const { role, farm_id } = req.user;
    const { start_date, end_date } = req.query;

    const validDate = (date) => {
      if (!date) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;

      const parsed = new Date(`${date}T00:00:00Z`);

      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
      );
    };

    if (!validDate(start_date) || !validDate(end_date)) {
      return res.status(400).json({
        success: false,
        message: "Dates must use YYYY-MM-DD format",
      });
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date",
      });
    }

    if (role !== "ADMINISTRATOR" && !farm_id) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to a farm",
      });
    }

    const values = [start_date || null, end_date || null];

    let farmCondition = "";

    if (role !== "ADMINISTRATOR") {
      values.push(farm_id);
      farmCondition = "AND a.farm_id = $3";
    }

    const filter = `
      WHERE ($1::date IS NULL OR m.record_date >= $1::date)
      AND ($2::date IS NULL OR m.record_date <= $2::date)
      ${farmCondition}
    `;

    // Overall statistics and average daily production
    const overallQuery = `
      WITH daily_totals AS (
        SELECT
          m.record_date,
          SUM(m.quantity_litres) AS daily_total
        FROM milk_record m
        JOIN animal a ON m.animal_id = a.animal_id
        ${filter}
        GROUP BY m.record_date
      )
      SELECT
        COALESCE(SUM(daily_total), 0) AS total_litres,
        COUNT(*) AS production_days,
        COALESCE(AVG(daily_total), 0) AS average_daily_litres
      FROM daily_totals
    `;

    // Five highest-producing animals
    const topAnimalsQuery = `
      SELECT
        a.animal_id,
        a.tag_number,
        a.name AS animal_name,
        SUM(m.quantity_litres) AS total_litres,
        COUNT(DISTINCT m.record_date) AS production_days
      FROM milk_record m
      JOIN animal a ON m.animal_id = a.animal_id
      ${filter}
      GROUP BY a.animal_id, a.tag_number, a.name
      ORDER BY total_litres DESC
      LIMIT 5
    `;

    // Daily production trend
    const trendQuery = `
      SELECT
        m.record_date,
        SUM(m.quantity_litres) AS total_litres
      FROM milk_record m
      JOIN animal a ON m.animal_id = a.animal_id
      ${filter}
      GROUP BY m.record_date
      ORDER BY m.record_date ASC
    `;

    // Production grouped by session
    const sessionQuery = `
      SELECT
        COALESCE(m.session, 'UNSPECIFIED') AS session,
        SUM(m.quantity_litres) AS total_litres,
        COUNT(*) AS total_records
      FROM milk_record m
      JOIN animal a ON m.animal_id = a.animal_id
      ${filter}
      GROUP BY m.session
      ORDER BY total_litres DESC
    `;

    const [overall, topAnimals, trend, sessions] = await Promise.all([
      pool.query(overallQuery, values),
      pool.query(topAnimalsQuery, values),
      pool.query(trendQuery, values),
      pool.query(sessionQuery, values),
    ]);

    res.status(200).json({
      success: true,
      filters: {
        start_date: start_date || null,
        end_date: end_date || null,
      },
      analytics: {
        ...overall.rows[0],
        highest_producing_animal: topAnimals.rows[0] || null,
      },
      top_producing_animals: topAnimals.rows,
      daily_production_trend: trend.rows,
      production_by_session: sessions.rows,
    });
  } catch (error) {
    next(error);
  }
}
