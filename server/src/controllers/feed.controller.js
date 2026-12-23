import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";
import { calculateFeedCostPerLitre } from "../services/decision-support.service.js";

function hasFeedExpense(cost) {
  return cost !== null && cost !== undefined && Number(cost) > 0;
}

function getFeedExpenseDescription(feedType, quantity, unit) {
  return `Feed: ${feedType.trim()} — ${quantity} ${unit.trim()}`;
}

// GET all feed records
export async function getFeedRecords(req, res, next) {
  try {
    const { role, farm_id } = req.user;
    const { animal_id, feed_type, unit, start_date, end_date } = req.query;

    // Validate date filters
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

    const conditions = [];
    const values = [];

    const addCondition = (condition, value) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    // Restrict non-administrators to their assigned farm
    if (role !== "ADMINISTRATOR") {
      if (!farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm",
        });
      }

      addCondition("f.farm_id = ?", farm_id);
    }

    if (animal_id) {
      addCondition("fr.animal_id = ?", animal_id);
    }

    if (feed_type) {
      addCondition("fr.feed_type ILIKE ?", `%${feed_type}%`);
    }

    if (unit) {
      addCondition("fr.unit = ?", unit);
    }

    if (start_date) {
      addCondition("fr.recorded_at >= ?::date", start_date);
    }

    if (end_date) {
      addCondition("fr.recorded_at < (?::date + INTERVAL '1 day')", end_date);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const query = `
      SELECT
        fr.*,
        f.farm_name,
        a.tag_number,
        a.name AS animal_name,
        u.full_name AS recorded_by_name
      FROM feed_record fr
      JOIN farm f ON fr.farm_id = f.farm_id
      LEFT JOIN animal a ON fr.animal_id = a.animal_id
      LEFT JOIN "user" u ON fr.recorded_by = u.user_id
      ${whereClause}
      ORDER BY fr.recorded_at DESC, fr.feed_record_id DESC
    `;

    const result = await pool.query(query, values);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      filters: {
        animal_id: animal_id || null,
        feed_type: feed_type || null,
        unit: unit || null,
        start_date: start_date || null,
        end_date: end_date || null,
      },
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

// GET a single feed record
export async function getFeedRecordById(req, res, next) {
  try {
    const { id } = req.params;
    const { role, farm_id } = req.user;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid feed record ID",
      });
    }

    const values = [id];

    let query = `
      SELECT
        fr.*,
        f.farm_name,
        a.tag_number,
        a.name AS animal_name,
        u.full_name AS recorded_by_name
      FROM feed_record fr
      JOIN farm f ON fr.farm_id = f.farm_id
      LEFT JOIN animal a ON fr.animal_id = a.animal_id
      LEFT JOIN "user" u ON fr.recorded_by = u.user_id
      WHERE fr.feed_record_id = $1
    `;

    if (role !== "ADMINISTRATOR") {
      if (!farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm",
        });
      }

      query += " AND fr.farm_id = $2";
      values.push(farm_id);
    }

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Feed record not found",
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

// CREATE a feed record
export async function createFeedRecord(req, res, next) {
  try {
    const {
      farm_id: requestedFarmId,
      animal_id,
      feed_type,
      quantity,
      unit,
      cost,
    } = req.body;

    const { user_id, role, farm_id } = req.user;

    // Validate required fields
    if (
      !feed_type ||
      typeof feed_type !== "string" ||
      !feed_type.trim() ||
      !unit ||
      typeof unit !== "string" ||
      !unit.trim() ||
      quantity === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Feed type, quantity and unit are required",
      });
    }

    if (feed_type.trim().length > 120 || unit.trim().length > 30) {
      return res.status(400).json({
        success: false,
        message: "Feed type or unit exceeds the allowed length",
      });
    }

    // Validate quantity
    if (
      !Number.isFinite(Number(quantity)) ||
      Number(quantity) <= 0 ||
      Number(quantity) > 99999999.99 ||
      !/^\d+(\.\d{1,2})?$/.test(String(quantity))
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Quantity must be greater than zero with at most two decimal places",
      });
    }

    // Validate optional cost
    if (
      cost !== undefined &&
      cost !== null &&
      (!Number.isFinite(Number(cost)) ||
        Number(cost) < 0 ||
        Number(cost) > 9999999999.99 ||
        !/^\d+(\.\d{1,2})?$/.test(String(cost)))
    ) {
      return res.status(400).json({
        success: false,
        message: "Cost must be zero or greater with at most two decimal places",
      });
    }

    // Determine farm assignment
    let targetFarmId;

    if (role === "ADMINISTRATOR") {
      targetFarmId = requestedFarmId;

      if (
        !targetFarmId ||
        !/^\d+$/.test(String(targetFarmId)) ||
        Number(targetFarmId) <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Administrators must provide a valid farm ID",
        });
      }
    } else {
      if (!farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm",
        });
      }

      targetFarmId = farm_id;
    }

    // Confirm farm exists
    const farmResult = await pool.query(
      "SELECT farm_id FROM farm WHERE farm_id = $1",
      [targetFarmId],
    );

    if (farmResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Farm not found",
      });
    }

    // Validate optional animal assignment
    if (animal_id !== undefined && animal_id !== null) {
      if (!/^\d+$/.test(String(animal_id)) || Number(animal_id) <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid animal ID",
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

      const animal = animalResult.rows[0];

      if (Number(animal.farm_id) !== Number(targetFarmId)) {
        return res.status(403).json({
          success: false,
          message: "Animal does not belong to the selected farm",
        });
      }

      if (animal.status !== "ACTIVE") {
        return res.status(400).json({
          success: false,
          message: "Cannot record feed for an inactive animal",
        });
      }
    }

    const client = await pool.connect();
    let result;

    try {
      await client.query("BEGIN");

      let transactionId = null;
      if (hasFeedExpense(cost)) {
        const expenseResult = await client.query(
          `INSERT INTO financial_transaction (
            farm_id,
            transaction_type,
            category,
            amount,
            description,
            recorded_by
          )
          VALUES ($1, 'EXPENSE', 'Feed', $2, $3, $4)
          RETURNING transaction_id`,
          [
            targetFarmId,
            cost,
            getFeedExpenseDescription(feed_type, quantity, unit),
            user_id,
          ],
        );
        transactionId = expenseResult.rows[0].transaction_id;
      }

      result = await client.query(
        `INSERT INTO feed_record (
          farm_id,
          animal_id,
          recorded_by,
          feed_type,
          quantity,
          unit,
          cost,
          transaction_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *`,
        [
          targetFarmId,
          animal_id ?? null,
          user_id,
          feed_type.trim(),
          quantity,
          unit.trim(),
          cost ?? null,
          transactionId,
        ],
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    // Record audit activity
    await logAudit({
      user_id,
      farm_id: targetFarmId,
      action: "FEED_RECORD_CREATED",
      entity_name: "feed_record",
      entity_id: result.rows[0].feed_record_id,
      details: {
        animal_id: animal_id ?? null,
        feed_type: result.rows[0].feed_type,
        quantity: result.rows[0].quantity,
        unit: result.rows[0].unit,
        cost: result.rows[0].cost,
      },
      ip_address: req.ip,
    });

    res.status(201).json({
      success: true,
      message: "Feed record created successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// UPDATE a feed record
export async function updateFeedRecord(req, res, next) {
  try {
    const { id } = req.params;
    const { role, farm_id } = req.user;

    const { animal_id, feed_type, quantity, unit, cost } = req.body;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid feed record ID",
      });
    }

    // Retrieve existing feed record
    const existingResult = await pool.query(
      "SELECT * FROM feed_record WHERE feed_record_id = $1",
      [id],
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Feed record not found",
      });
    }

    const existing = existingResult.rows[0];

    // Enforce farm access
    if (
      role !== "ADMINISTRATOR" &&
      (!farm_id || Number(existing.farm_id) !== Number(farm_id))
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot update this feed record",
      });
    }

    // Validate feed type
    const newFeedType = feed_type ?? existing.feed_type;

    if (
      typeof newFeedType !== "string" ||
      !newFeedType.trim() ||
      newFeedType.trim().length > 120
    ) {
      return res.status(400).json({
        success: false,
        message: "Feed type is required and must not exceed 120 characters",
      });
    }

    // Validate quantity
    const newQuantity = quantity ?? existing.quantity;

    if (
      !Number.isFinite(Number(newQuantity)) ||
      Number(newQuantity) <= 0 ||
      Number(newQuantity) > 99999999.99 ||
      !/^\d+(\.\d{1,2})?$/.test(String(newQuantity))
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Quantity must be greater than zero with at most two decimal places",
      });
    }

    // Validate unit
    const newUnit = unit ?? existing.unit;

    if (
      typeof newUnit !== "string" ||
      !newUnit.trim() ||
      newUnit.trim().length > 30
    ) {
      return res.status(400).json({
        success: false,
        message: "Unit is required and must not exceed 30 characters",
      });
    }

    // Validate cost
    const newCost = cost === undefined ? existing.cost : cost;

    if (
      newCost !== null &&
      (!Number.isFinite(Number(newCost)) ||
        Number(newCost) < 0 ||
        Number(newCost) > 9999999999.99 ||
        !/^\d+(\.\d{1,2})?$/.test(String(newCost)))
    ) {
      return res.status(400).json({
        success: false,
        message: "Cost must be zero or greater with at most two decimal places",
      });
    }

    // Validate optional animal assignment
    const newAnimalId =
      animal_id === undefined ? existing.animal_id : animal_id;

    if (newAnimalId !== null) {
      if (!/^\d+$/.test(String(newAnimalId)) || Number(newAnimalId) <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid animal ID",
        });
      }

      const animalResult = await pool.query(
        "SELECT farm_id, status FROM animal WHERE animal_id = $1",
        [newAnimalId],
      );

      if (animalResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Animal not found",
        });
      }

      const animal = animalResult.rows[0];

      if (Number(animal.farm_id) !== Number(existing.farm_id)) {
        return res.status(403).json({
          success: false,
          message: "Animal does not belong to this farm",
        });
      }

      if (animal.status !== "ACTIVE") {
        return res.status(400).json({
          success: false,
          message: "Cannot assign feed to an inactive animal",
        });
      }
    }

    const client = await pool.connect();
    let result;

    try {
      await client.query("BEGIN");

      let transactionId = existing.transaction_id || null;
      const description = getFeedExpenseDescription(
        newFeedType,
        newQuantity,
        newUnit,
      );

      if (hasFeedExpense(newCost) && transactionId) {
        await client.query(
          `UPDATE financial_transaction
           SET transaction_type = 'EXPENSE',
               category = 'Feed',
               amount = $1,
               description = $2
           WHERE transaction_id = $3`,
          [newCost, description, transactionId],
        );
      } else if (hasFeedExpense(newCost)) {
        const expenseResult = await client.query(
          `INSERT INTO financial_transaction (
            farm_id,
            transaction_type,
            category,
            amount,
            transaction_date,
            description,
            recorded_by
          )
          VALUES (
            $1,
            'EXPENSE',
            'Feed',
            $2,
            (SELECT recorded_at::date FROM feed_record WHERE feed_record_id = $3),
            $4,
            $5
          )
          RETURNING transaction_id`,
          [
            existing.farm_id,
            newCost,
            id,
            description,
            req.user.user_id,
          ],
        );
        transactionId = expenseResult.rows[0].transaction_id;
      } else {
        transactionId = null;
      }

      result = await client.query(
        `UPDATE feed_record
         SET animal_id = $1,
             feed_type = $2,
             quantity = $3,
             unit = $4,
             cost = $5,
             transaction_id = $6
         WHERE feed_record_id = $7
         RETURNING *`,
        [
          newAnimalId,
          newFeedType.trim(),
          newQuantity,
          newUnit.trim(),
          newCost,
          transactionId,
          id,
        ],
      );

      if (existing.transaction_id && !transactionId) {
        await client.query(
          "DELETE FROM financial_transaction WHERE transaction_id = $1",
          [existing.transaction_id],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    // Record audit activity
    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "FEED_RECORD_UPDATED",
      entity_name: "feed_record",
      entity_id: result.rows[0].feed_record_id,
      details: {
        previous: {
          animal_id: existing.animal_id,
          feed_type: existing.feed_type,
          quantity: existing.quantity,
          unit: existing.unit,
          cost: existing.cost,
        },
        updated: {
          animal_id: result.rows[0].animal_id,
          feed_type: result.rows[0].feed_type,
          quantity: result.rows[0].quantity,
          unit: result.rows[0].unit,
          cost: result.rows[0].cost,
        },
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      success: true,
      message: "Feed record updated successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// DELETE a feed record
export async function deleteFeedRecord(req, res, next) {
  try {
    const { id } = req.params;
    const { role, farm_id } = req.user;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid feed record ID",
      });
    }

    let query = `
      DELETE FROM feed_record
      WHERE feed_record_id = $1
    `;

    const values = [id];

    if (role !== "ADMINISTRATOR") {
      if (!farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm",
        });
      }

      query += " AND farm_id = $2";
      values.push(farm_id);
    }

    query += " RETURNING *";

    const client = await pool.connect();
    let result;

    try {
      await client.query("BEGIN");
      result = await client.query(query, values);

      if (result.rows[0]?.transaction_id) {
        await client.query(
          "DELETE FROM financial_transaction WHERE transaction_id = $1",
          [result.rows[0].transaction_id],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Feed record not found",
      });
    }

    const deletedRecord = result.rows[0];

    // Record audit activity
    await logAudit({
      user_id: req.user.user_id,
      farm_id: deletedRecord.farm_id,
      action: "FEED_RECORD_DELETED",
      entity_name: "feed_record",
      entity_id: deletedRecord.feed_record_id,
      details: {
        deleted_by: req.user.user_id,
        feed_type: deletedRecord.feed_type,
        quantity: deletedRecord.quantity,
        unit: deletedRecord.unit,
        cost: deletedRecord.cost,
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      success: true,
      message: "Feed record deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}

// GET feed consumption summary
export async function getFeedSummary(req, res, next) {
  try {
    const { role, farm_id } = req.user;
    const { start_date, end_date } = req.query;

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
      farmCondition = "AND fr.farm_id = $3";
    }

    const filter = `
      WHERE ($1::date IS NULL OR fr.recorded_at >= $1::date)
      AND (
        $2::date IS NULL OR
        fr.recorded_at < ($2::date + INTERVAL '1 day')
      )
      ${farmCondition}
    `;

    // Overall feed consumption and cost
    const overallQuery = `
      SELECT
        COUNT(*) AS total_records,
        COALESCE(SUM(fr.cost), 0) AS total_cost,
        COUNT(DISTINCT fr.animal_id) AS animals_fed,
        COUNT(*) FILTER (
          WHERE fr.animal_id IS NULL
        ) AS farm_wide_records
      FROM feed_record fr
      ${filter}
    `;

    // Feed quantity grouped by unit
    const quantityByUnitQuery = `
      SELECT
        fr.unit,
        SUM(fr.quantity) AS total_quantity,
        COUNT(*) AS total_records
      FROM feed_record fr
      ${filter}
      GROUP BY fr.unit
      ORDER BY total_quantity DESC
    `;

    // Consumption grouped by feed type and unit
    const feedTypeQuery = `
      SELECT
        fr.feed_type,
        fr.unit,
        SUM(fr.quantity) AS total_quantity,
        COALESCE(SUM(fr.cost), 0) AS total_cost,
        COUNT(*) AS total_records
      FROM feed_record fr
      ${filter}
      GROUP BY fr.feed_type, fr.unit
      ORDER BY total_quantity DESC
    `;

    // Consumption grouped by animal
    const animalQuery = `
      SELECT
        fr.animal_id,
        COALESCE(a.tag_number, 'FARM-WIDE') AS tag_number,
        COALESCE(a.name, 'Not assigned to an animal') AS animal_name,
        fr.unit,
        SUM(fr.quantity) AS total_quantity,
        COALESCE(SUM(fr.cost), 0) AS total_cost,
        COUNT(*) AS total_records
      FROM feed_record fr
      LEFT JOIN animal a ON fr.animal_id = a.animal_id
      ${filter}
      GROUP BY
        fr.animal_id,
        a.tag_number,
        a.name,
        fr.unit
      ORDER BY total_quantity DESC
    `;

    const milkFarmCondition =
      role !== "ADMINISTRATOR" ? "AND a.farm_id = $3" : "";
    const milkQuery = `
      SELECT COALESCE(SUM(m.quantity_litres), 0) AS total_milk_litres
      FROM milk_record m
      JOIN animal a ON a.animal_id = m.animal_id
      WHERE ($1::date IS NULL OR m.record_date >= $1::date)
        AND ($2::date IS NULL OR m.record_date <= $2::date)
        ${milkFarmCondition}
    `;

    const [overall, quantityByUnit, feedTypes, animals, milk] =
      await Promise.all([
        pool.query(overallQuery, values),
        pool.query(quantityByUnitQuery, values),
        pool.query(feedTypeQuery, values),
        pool.query(animalQuery, values),
        pool.query(milkQuery, values),
      ]);

    const totalMilkLitres = Number(milk.rows[0].total_milk_litres || 0);
    const totalFeedCost = Number(overall.rows[0].total_cost || 0);

    res.status(200).json({
      success: true,
      filters: {
        start_date: start_date || null,
        end_date: end_date || null,
      },
      summary: {
        ...overall.rows[0],
        total_milk_litres: totalMilkLitres,
        feed_cost_per_litre: calculateFeedCostPerLitre(
          totalFeedCost,
          totalMilkLitres,
        ),
      },
      consumption_by_unit: quantityByUnit.rows,
      consumption_by_feed_type: feedTypes.rows,
      consumption_by_animal: animals.rows,
    });
  } catch (error) {
    next(error);
  }
}
