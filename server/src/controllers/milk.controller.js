
import { pool } from "../config/db.js";

// GET all milk records
export async function getMilkRecords(req, res, next) {
  try {
    const { role, farm_id } = req.user;

    let query;
    let values = [];

    if (role === "ADMINISTRATOR") {
      query = `
        SELECT
          m.*,
          a.tag_number,
          a.name AS animal_name,
          u.full_name AS recorded_by_name
        FROM milk_record m
        JOIN animal a ON m.animal_id = a.animal_id
        LEFT JOIN "user" u ON m.recorded_by = u.user_id
        ORDER BY m.record_date DESC, m.milk_record_id DESC
      `;
    } else {
      if (!farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm"
        });
      }

      query = `
        SELECT
          m.*,
          a.tag_number,
          a.name AS animal_name,
          u.full_name AS recorded_by_name
        FROM milk_record m
        JOIN animal a ON m.animal_id = a.animal_id
        LEFT JOIN "user" u ON m.recorded_by = u.user_id
        WHERE a.farm_id = $1
        ORDER BY m.record_date DESC, m.milk_record_id DESC
      `;

      values = [farm_id];
    }

    const result = await pool.query(query, values);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows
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
          message: "You are not assigned to a farm"
        });
      }

      query += " AND a.farm_id = $2";
      values.push(farm_id);
    }

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Milk record not found"
      });
    }

    res.status(200).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// CREATE a milk record
export async function createMilkRecord(req, res, next) {
  try {
    const { animal_id, record_date, session, quantity_litres, notes } = req.body;
    const { user_id, role, farm_id } = req.user;

    if (!animal_id || quantity_litres === undefined) {
      return res.status(400).json({
        success: false,
        message: "Animal ID and milk quantity are required"
      });
    }

    if (!Number.isFinite(Number(quantity_litres)) || Number(quantity_litres) < 0) {
      return res.status(400).json({
        success: false,
        message: "Milk quantity must be a valid non-negative number"
      });
    }

    if (
      session &&
      !["MORNING", "EVENING", "OTHER"].includes(session)
    ) {
      return res.status(400).json({
        success: false,
        message: "Session must be MORNING, EVENING or OTHER"
      });
    }

    const animalResult = await pool.query(
      "SELECT animal_id, farm_id FROM animal WHERE animal_id = $1",
      [animal_id]
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found"
      });
    }

    const animal = animalResult.rows[0];

    if (role !== "ADMINISTRATOR" && Number(animal.farm_id) !== Number(farm_id)) {
      return res.status(403).json({
        success: false,
        message: "You cannot record milk for an animal outside your farm"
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
        notes || null
      ]
    );

    res.status(201).json({
      success: true,
      message: "Milk production recorded successfully",
      data: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// UPDATE a milk record
export async function updateMilkRecord(req, res, next) {
  try {
    const { id } = req.params;
    const { role, farm_id } = req.user;
    const { animal_id, record_date, session, quantity_litres, notes } = req.body;

    const existingResult = await pool.query(
      `SELECT m.*, a.farm_id
       FROM milk_record m
       JOIN animal a ON m.animal_id = a.animal_id
       WHERE m.milk_record_id = $1`,
      [id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Milk record not found"
      });
    }

    const existing = existingResult.rows[0];

    if (role !== "ADMINISTRATOR" && Number(existing.farm_id) !== Number(farm_id)) {
      return res.status(403).json({
        success: false,
        message: "You cannot update this milk record"
      });
    }

    const newAnimalId = animal_id ?? existing.animal_id;

    if (animal_id !== undefined) {
      const animalResult = await pool.query(
        "SELECT farm_id FROM animal WHERE animal_id = $1",
        [newAnimalId]
      );

      if (
        animalResult.rows.length === 0 ||
        (role !== "ADMINISTRATOR" &&
          Number(animalResult.rows[0].farm_id) !== Number(farm_id))
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid animal for this farm"
        });
      }
    }

    const newQuantity = quantity_litres ?? existing.quantity_litres;

    if (!Number.isFinite(Number(newQuantity)) || Number(newQuantity) < 0) {
      return res.status(400).json({
        success: false,
        message: "Milk quantity must be a valid non-negative number"
      });
    }

    const newSession = session ?? existing.session;

    if (
      newSession &&
      !["MORNING", "EVENING", "OTHER"].includes(newSession)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid milk production session"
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
        id
      ]
    );

    res.status(200).json({
      success: true,
      message: "Milk record updated successfully",
      data: result.rows[0]
    });
  } catch (error) {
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
          message: "You are not assigned to a farm"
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
        message: "Milk record not found"
      });
    }

    res.status(200).json({
      success: true,
      message: "Milk record deleted successfully"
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

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(start_date) || !isValidDate(end_date)) {
      return res.status(400).json({
        success: false,
        message: "Dates must use the YYYY-MM-DD format"
      });
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date"
      });
    }

    if (role !== "ADMINISTRATOR" && !farm_id) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to a farm"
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
      pool.query(dailyQuery, values)
    ]);

    res.status(200).json({
      success: true,
      filters: {
        start_date: start_date || null,
        end_date: end_date || null
      },
      summary: overall.rows[0],
      production_by_animal: animals.rows,
      daily_production: daily.rows
    });

  } catch (error) {
    next(error);
  }
}
