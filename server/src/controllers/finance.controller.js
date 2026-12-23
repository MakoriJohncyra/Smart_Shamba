import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";

export async function getFinancialTransactions(req, res, next) {
  try {
    const {
      transaction_type,
      category,
      start_date,
      end_date,
      min_amount,
      max_amount,
    } = req.query;

    const conditions = [];
    const values = [];

    const addFilter = (condition, value) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    // Restrict non-administrators to their assigned farm
    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addFilter("ft.farm_id = ?", req.user.farm_id);
    }

    // Transaction type filter
    if (transaction_type) {
      const type = transaction_type.toUpperCase();

      if (!["INCOME", "EXPENSE"].includes(type)) {
        return res.status(400).json({
          message: "Transaction type must be INCOME or EXPENSE.",
        });
      }

      addFilter("ft.transaction_type = ?", type);
    }

    // Category filter
    if (category) {
      addFilter("ft.category ILIKE ?", `%${category.trim()}%`);
    }

    // Date validation
    const isValidDate = (date) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (start_date) {
      if (!isValidDate(start_date)) {
        return res.status(400).json({
          message: "Invalid start date.",
        });
      }

      addFilter("ft.transaction_date >= ?", start_date);
    }

    if (end_date) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addFilter("ft.transaction_date <= ?", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be after end date.",
      });
    }

    // Amount filters
    const isValidAmount = (amount) =>
      /^\d+(\.\d{1,2})?$/.test(amount) &&
      Number.isFinite(Number(amount)) &&
      Number(amount) >= 0;

    if (min_amount !== undefined) {
      if (!isValidAmount(min_amount)) {
        return res.status(400).json({
          message: "Minimum amount must be a valid non-negative amount.",
        });
      }

      addFilter("ft.amount >= ?", min_amount);
    }

    if (max_amount !== undefined) {
      if (!isValidAmount(max_amount)) {
        return res.status(400).json({
          message: "Maximum amount must be a valid non-negative amount.",
        });
      }

      addFilter("ft.amount <= ?", max_amount);
    }

    if (
      min_amount !== undefined &&
      max_amount !== undefined &&
      Number(min_amount) > Number(max_amount)
    ) {
      return res.status(400).json({
        message: "Minimum amount cannot exceed maximum amount.",
      });
    }

    const query = `
      SELECT
        ft.*,
        f.farm_name,
        u.full_name AS recorded_by_name,
        s.sale_id,
        fr.feed_record_id
      FROM financial_transaction ft
      JOIN farm f ON ft.farm_id = f.farm_id
      LEFT JOIN "user" u ON ft.recorded_by = u.user_id
      LEFT JOIN sale s ON s.transaction_id = ft.transaction_id
      LEFT JOIN feed_record fr ON fr.transaction_id = ft.transaction_id
      ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
      ORDER BY ft.transaction_date DESC, ft.transaction_id DESC
    `;

    const result = await pool.query(query, values);

    res.status(200).json({
      count: result.rows.length,
      transactions: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getFinancialTransactionById(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid transaction ID.",
      });
    }

    const values = [id];
    let farmCondition = "";

    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      values.push(req.user.farm_id);
      farmCondition = "AND ft.farm_id = $2";
    }

    const result = await pool.query(
      `SELECT
         ft.*,
         f.farm_name,
         u.full_name AS recorded_by_name,
         s.sale_id,
         fr.feed_record_id
       FROM financial_transaction ft
       JOIN farm f ON ft.farm_id = f.farm_id
       LEFT JOIN "user" u ON ft.recorded_by = u.user_id
       LEFT JOIN sale s ON s.transaction_id = ft.transaction_id
       LEFT JOIN feed_record fr ON fr.transaction_id = ft.transaction_id
       WHERE ft.transaction_id = $1
       ${farmCondition}`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Financial transaction not found.",
      });
    }

    res.status(200).json({
      transaction: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}
export async function createFinancialTransaction(req, res, next) {
  try {
    const {
      farm_id,
      transaction_type,
      category,
      amount,
      transaction_date,
      description,
    } = req.body;

    // Determine the farm
    let targetFarmId = farm_id;

    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      targetFarmId = req.user.farm_id;

      if (
        farm_id !== undefined &&
        Number(farm_id) !== Number(req.user.farm_id)
      ) {
        return res.status(403).json({
          message: "You cannot record transactions for another farm.",
        });
      }
    }

    if (!/^\d+$/.test(String(targetFarmId))) {
      return res.status(400).json({
        message: "A valid farm ID is required.",
      });
    }

    // Validate transaction type
    const type = typeof transaction_type === "string"
      ? transaction_type.trim().toUpperCase()
      : "";

    if (!["INCOME", "EXPENSE"].includes(type)) {
      return res.status(400).json({
        message: "Transaction type must be INCOME or EXPENSE.",
      });
    }

    // Validate category
    if (
      typeof category !== "string" ||
      !category.trim() ||
      category.trim().length > 100
    ) {
      return res.status(400).json({
        message: "Category is required and must not exceed 100 characters.",
      });
    }

    // Validate amount
    if (
      amount === undefined ||
      amount === null ||
      amount === "" ||
      !/^\d+(\.\d{1,2})?$/.test(String(amount)) ||
      !Number.isFinite(Number(amount)) ||
      Number(amount) < 0 ||
      Number(amount) > 9999999999.99
    ) {
      return res.status(400).json({
        message: "Amount must be a valid non-negative number with up to two decimal places.",
      });
    }

    // Validate transaction date
    const finalDate = transaction_date || new Date().toISOString().slice(0, 10);

    const isValidDate = (date) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(finalDate)) {
      return res.status(400).json({
        message: "Invalid transaction date.",
      });
    }

    // Validate description
    if (
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      return res.status(400).json({
        message: "Description must be text.",
      });
    }

    // Verify farm exists
    const farmResult = await pool.query(
      `SELECT farm_id FROM farm WHERE farm_id = $1`,
      [targetFarmId]
    );

    if (farmResult.rows.length === 0) {
      return res.status(404).json({
        message: "Farm not found.",
      });
    }

    // Create transaction
    const result = await pool.query(
      `INSERT INTO financial_transaction (
        farm_id,
        transaction_type,
        category,
        amount,
        transaction_date,
        description,
        recorded_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        targetFarmId,
        type,
        category.trim(),
        amount,
        finalDate,
        description?.trim() || null,
        req.user.user_id,
      ]
    );

    const transaction = result.rows[0];

    // Audit log
    await logAudit({
      user_id: req.user.user_id,
      farm_id: targetFarmId,
      action: "FINANCIAL_TRANSACTION_CREATED",
      entity_name: "financial_transaction",
      entity_id: transaction.transaction_id,
      details: {
        transaction_type: transaction.transaction_type,
        category: transaction.category,
        amount: transaction.amount,
      },
      ip_address: req.ip,
    });

    res.status(201).json({
      message: "Financial transaction recorded successfully.",
      transaction,
    });
  } catch (error) {
    next(error);
  }
}
export async function updateFinancialTransaction(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid transaction ID.",
      });
    }

    const existingResult = await pool.query(
      `SELECT *
       FROM financial_transaction
       WHERE transaction_id = $1`,
      [id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        message: "Financial transaction not found.",
      });
    }

    const existing = existingResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(existing.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot update this transaction.",
      });
    }

    const linkedSale = await pool.query(
      "SELECT sale_id FROM sale WHERE transaction_id = $1",
      [id],
    );

    if (linkedSale.rows.length > 0) {
      return res.status(409).json({
        message: "This income belongs to a sale. Edit it from the Sales page so both records stay synchronized.",
      });
    }

    const linkedFeed = await pool.query(
      "SELECT feed_record_id FROM feed_record WHERE transaction_id = $1",
      [id],
    );

    if (linkedFeed.rows.length > 0) {
      return res.status(409).json({
        message: "This expense belongs to a feed record. Edit it from the Feed page so both records stay synchronized.",
      });
    }

    const {
      transaction_type,
      category,
      amount,
      transaction_date,
      description,
    } = req.body;

    const finalType = transaction_type === undefined
      ? existing.transaction_type
      : typeof transaction_type === "string"
        ? transaction_type.trim().toUpperCase()
        : "";

    if (!["INCOME", "EXPENSE"].includes(finalType)) {
      return res.status(400).json({
        message: "Transaction type must be INCOME or EXPENSE.",
      });
    }

    const finalCategory = category === undefined
      ? existing.category
      : category;

    if (
      typeof finalCategory !== "string" ||
      !finalCategory.trim() ||
      finalCategory.trim().length > 100
    ) {
      return res.status(400).json({
        message: "Category is required and must not exceed 100 characters.",
      });
    }

    const finalAmount = amount === undefined
      ? existing.amount
      : amount;

    if (
      finalAmount === null ||
      finalAmount === "" ||
      !/^\d+(\.\d{1,2})?$/.test(String(finalAmount)) ||
      !Number.isFinite(Number(finalAmount)) ||
      Number(finalAmount) < 0 ||
      Number(finalAmount) > 9999999999.99
    ) {
      return res.status(400).json({
        message: "Amount must be a valid non-negative number with up to two decimal places.",
      });
    }

    const finalDate = transaction_date === undefined
      ? String(existing.transaction_date).slice(0, 10)
      : transaction_date;

    const isValidDate = (date) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(finalDate)) {
      return res.status(400).json({
        message: "Invalid transaction date.",
      });
    }

    const finalDescription = description === undefined
      ? existing.description
      : description === null || description === ""
        ? null
        : description;

    if (
      finalDescription !== null &&
      typeof finalDescription !== "string"
    ) {
      return res.status(400).json({
        message: "Description must be text.",
      });
    }

    const result = await pool.query(
      `UPDATE financial_transaction
       SET transaction_type = $1,
           category = $2,
           amount = $3,
           transaction_date = $4,
           description = $5
       WHERE transaction_id = $6
       RETURNING *`,
      [
        finalType,
        finalCategory.trim(),
        finalAmount,
        finalDate,
        finalDescription?.trim() || null,
        id,
      ]
    );

    const updated = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "FINANCIAL_TRANSACTION_UPDATED",
      entity_name: "financial_transaction",
      entity_id: id,
      details: {
        previous: {
          transaction_type: existing.transaction_type,
          category: existing.category,
          amount: existing.amount,
        },
        updated: {
          transaction_type: updated.transaction_type,
          category: updated.category,
          amount: updated.amount,
        },
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Financial transaction updated successfully.",
      transaction: updated,
    });
  } catch (error) {
    next(error);
  }
}
export async function deleteFinancialTransaction(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid transaction ID.",
      });
    }

    const linkedSale = await pool.query(
      `SELECT s.sale_id
       FROM sale s
       JOIN financial_transaction ft
         ON ft.transaction_id = s.transaction_id
       WHERE s.transaction_id = $1
         AND ($2 = 'ADMINISTRATOR' OR ft.farm_id = $3)`,
      [id, req.user.role, req.user.farm_id ?? null],
    );

    if (linkedSale.rows.length > 0) {
      return res.status(409).json({
        message: "This income belongs to a sale. Delete the sale from the Sales page so both records are removed together.",
      });
    }

    const linkedFeed = await pool.query(
      `SELECT fr.feed_record_id
       FROM feed_record fr
       JOIN financial_transaction ft
         ON ft.transaction_id = fr.transaction_id
       WHERE fr.transaction_id = $1
         AND ($2 = 'ADMINISTRATOR' OR ft.farm_id = $3)`,
      [id, req.user.role, req.user.farm_id ?? null],
    );

    if (linkedFeed.rows.length > 0) {
      return res.status(409).json({
        message: "This expense belongs to a feed record. Delete the record from the Feed page so both records are removed together.",
      });
    }

    const result = await pool.query(
      `DELETE FROM financial_transaction
       WHERE transaction_id = $1
         AND (
           $2 = 'ADMINISTRATOR'
           OR farm_id = $3
         )
       RETURNING *`,
      [id, req.user.role, req.user.farm_id ?? null]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Financial transaction not found or you do not have permission to delete it.",
      });
    }

    const deleted = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: deleted.farm_id,
      action: "FINANCIAL_TRANSACTION_DELETED",
      entity_name: "financial_transaction",
      entity_id: id,
      details: {
        transaction_type: deleted.transaction_type,
        category: deleted.category,
        amount: deleted.amount,
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Financial transaction deleted successfully.",
      transaction: deleted,
    });
  } catch (error) {
    next(error);
  }
}

export async function getFinancialSummary(req, res, next) {
  try {
    const { farm_id, start_date, end_date } = req.query;

    const conditions = [];
    const values = [];

    const addFilter = (condition, value) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    // Farm access control
    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addFilter("farm_id = ?", req.user.farm_id);
    } else if (farm_id !== undefined) {
      if (!/^\d+$/.test(String(farm_id))) {
        return res.status(400).json({
          message: "Invalid farm ID.",
        });
      }

      addFilter("farm_id = ?", farm_id);
    }

    // Date validation
    const isValidDate = (date) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (start_date) {
      if (!isValidDate(start_date)) {
        return res.status(400).json({
          message: "Invalid start date.",
        });
      }

      addFilter("transaction_date >= ?", start_date);
    }

    if (end_date) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addFilter("transaction_date <= ?", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be after end date.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    // Overall financial summary
    const summaryResult = await pool.query(
      `SELECT
         COALESCE(
           SUM(amount) FILTER (WHERE transaction_type = 'INCOME'),
           0
         ) AS total_income,
         COALESCE(
           SUM(amount) FILTER (WHERE transaction_type = 'EXPENSE'),
           0
         ) AS total_expenses,
         COALESCE(
           SUM(CASE
             WHEN transaction_type = 'INCOME' THEN amount
             WHEN transaction_type = 'EXPENSE' THEN -amount
             ELSE 0
           END),
           0
         ) AS net_profit,
         COUNT(*) AS transaction_count
       FROM financial_transaction
       ${whereClause}`,
      values
    );

    // Breakdown by transaction category
    const categoryResult = await pool.query(
      `SELECT
         transaction_type,
         category,
         SUM(amount) AS total_amount,
         COUNT(*) AS transaction_count
       FROM financial_transaction
       ${whereClause}
       GROUP BY transaction_type, category
       ORDER BY transaction_type, total_amount DESC`,
      values
    );

    res.status(200).json({
      message: "Financial summary retrieved successfully.",
      filters: {
        farm_id: farm_id || req.user.farm_id || null,
        start_date: start_date || null,
        end_date: end_date || null,
      },
      summary: summaryResult.rows[0],
      category_breakdown: categoryResult.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getFinancialAnalytics(req, res, next) {
  try {
    const { farm_id, start_date, end_date } = req.query;

    const conditions = [];
    const values = [];

    const addFilter = (condition, value) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    // Farm access control
    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addFilter("farm_id = ?", req.user.farm_id);
    } else if (farm_id !== undefined) {
      if (!/^\d+$/.test(String(farm_id))) {
        return res.status(400).json({
          message: "Invalid farm ID.",
        });
      }

      addFilter("farm_id = ?", farm_id);
    }

    // Date validation
    const isValidDate = (date) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (start_date) {
      if (!isValidDate(start_date)) {
        return res.status(400).json({
          message: "Invalid start date.",
        });
      }

      addFilter("transaction_date >= ?", start_date);
    }

    if (end_date) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addFilter("transaction_date <= ?", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be after end date.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const result = await pool.query(
      `SELECT
         TO_CHAR(DATE_TRUNC('month', transaction_date), 'YYYY-MM') AS month,
         COALESCE(
           SUM(amount) FILTER (WHERE transaction_type = 'INCOME'),
           0
         ) AS total_income,
         COALESCE(
           SUM(amount) FILTER (WHERE transaction_type = 'EXPENSE'),
           0
         ) AS total_expenses,
         COALESCE(
           SUM(
             CASE
               WHEN transaction_type = 'INCOME' THEN amount
               WHEN transaction_type = 'EXPENSE' THEN -amount
               ELSE 0
             END
           ),
           0
         ) AS net_profit,
         COUNT(*) AS transaction_count
       FROM financial_transaction
       ${whereClause}
       GROUP BY DATE_TRUNC('month', transaction_date)
       ORDER BY DATE_TRUNC('month', transaction_date) ASC`,
      values
    );

    res.status(200).json({
      message: "Financial analytics retrieved successfully.",
      analytics: result.rows,
    });
  } catch (error) {
    next(error);
  }
}