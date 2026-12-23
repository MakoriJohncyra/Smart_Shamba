import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";

function getSaleIncomeDescription(productDescription, buyerName) {
  return `Sale: ${productDescription.trim()}${
    buyerName?.trim() ? ` — Buyer: ${buyerName.trim()}` : ""
  }`;
}

export async function getSales(req, res, next) {
  try {
    const {
      animal_id,
      product_description,
      start_date,
      end_date,
      min_amount,
      max_amount,
      buyer_name,
    } = req.query;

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

      addFilter("s.farm_id = ?", req.user.farm_id);
    }

    // Animal filter
    if (animal_id !== undefined) {
      if (!/^\d+$/.test(String(animal_id))) {
        return res.status(400).json({
          message: "Invalid animal ID.",
        });
      }

      addFilter("s.animal_id = ?", animal_id);
    }

    // Product description filter
    if (product_description) {
      addFilter(
        "s.product_description ILIKE ?",
        `%${product_description.trim()}%`
      );
    }

    // Buyer filter
    if (buyer_name) {
      addFilter("s.buyer_name ILIKE ?", `%${buyer_name.trim()}%`);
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

      addFilter("s.sale_date >= ?", start_date);
    }

    if (end_date) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addFilter("s.sale_date <= ?", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be after end date.",
      });
    }

    // Amount filters
    const isValidAmount = (amount) =>
      /^\d+(\.\d{1,2})?$/.test(String(amount)) &&
      Number.isFinite(Number(amount)) &&
      Number(amount) >= 0;

    if (min_amount !== undefined) {
      if (!isValidAmount(min_amount)) {
        return res.status(400).json({
          message: "Minimum amount must be a valid non-negative amount.",
        });
      }

      addFilter("s.total_amount >= ?", min_amount);
    }

    if (max_amount !== undefined) {
      if (!isValidAmount(max_amount)) {
        return res.status(400).json({
          message: "Maximum amount must be a valid non-negative amount.",
        });
      }

      addFilter("s.total_amount <= ?", max_amount);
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

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const result = await pool.query(
      `SELECT
         s.*,
         f.farm_name,
         a.tag_number AS animal_tag,
         a.name AS animal_name,
         u.full_name AS recorded_by_name
       FROM sale s
       JOIN farm f ON s.farm_id = f.farm_id
       LEFT JOIN animal a ON s.animal_id = a.animal_id
       LEFT JOIN "user" u ON s.recorded_by = u.user_id
       ${whereClause}
       ORDER BY s.sale_date DESC, s.sale_id DESC`,
      values
    );

    res.status(200).json({
      count: result.rows.length,
      sales: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSaleById(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid sale ID.",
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
      farmCondition = "AND s.farm_id = $2";
    }

    const result = await pool.query(
      `SELECT
         s.*,
         f.farm_name,
         a.tag_number AS animal_tag,
         a.name AS animal_name,
         u.full_name AS recorded_by_name
       FROM sale s
       JOIN farm f ON s.farm_id = f.farm_id
       LEFT JOIN animal a ON s.animal_id = a.animal_id
       LEFT JOIN "user" u ON s.recorded_by = u.user_id
       WHERE s.sale_id = $1
       ${farmCondition}`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Sale record not found.",
      });
    }

    res.status(200).json({
      sale: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}
export async function createSale(req, res, next) {
  try {
    const {
      farm_id,
      animal_id,
      product_description,
      quantity,
      unit,
      unit_price,
      buyer_name,
      sale_date,
    } = req.body;

    // Determine target farm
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
          message: "You cannot record sales for another farm.",
        });
      }
    }

    if (!/^\d+$/.test(String(targetFarmId))) {
      return res.status(400).json({
        message: "A valid farm ID is required.",
      });
    }

    // Validate product description
    if (
      typeof product_description !== "string" ||
      !product_description.trim() ||
      product_description.trim().length > 180
    ) {
      return res.status(400).json({
        message: "Product description is required and must not exceed 180 characters.",
      });
    }

    // Validate quantity
    const isValidPositiveNumber = (value, maxDigits) => {
      const pattern = new RegExp(`^\\d{1,${maxDigits}}(\\.\\d{1,2})?$`);

      return (
        value !== undefined &&
        value !== null &&
        pattern.test(String(value)) &&
        Number.isFinite(Number(value)) &&
        Number(value) > 0
      );
    };

    if (!isValidPositiveNumber(quantity, 8)) {
      return res.status(400).json({
        message: "Quantity must be a positive number with up to two decimal places.",
      });
    }

    // Validate unit
    if (
      typeof unit !== "string" ||
      !unit.trim() ||
      unit.trim().length > 30
    ) {
      return res.status(400).json({
        message: "Unit is required and must not exceed 30 characters.",
      });
    }

    // Validate unit price
    if (
      unit_price === undefined ||
      unit_price === null ||
      !/^\d{1,10}(\.\d{1,2})?$/.test(String(unit_price)) ||
      !Number.isFinite(Number(unit_price)) ||
      Number(unit_price) < 0
    ) {
      return res.status(400).json({
        message: "Unit price must be a valid non-negative amount with up to two decimal places.",
      });
    }

    // Calculate total amount
    const totalAmount = Number(
      (Number(quantity) * Number(unit_price)).toFixed(2)
    );

    if (!Number.isFinite(totalAmount) || totalAmount > 9999999999.99) {
      return res.status(400).json({
        message: "Calculated total amount exceeds the allowed limit.",
      });
    }

    // Validate optional buyer name
    if (
      buyer_name !== undefined &&
      buyer_name !== null &&
      (typeof buyer_name !== "string" || buyer_name.trim().length > 150)
    ) {
      return res.status(400).json({
        message: "Buyer name must be text and must not exceed 150 characters.",
      });
    }

    // Validate sale date
    const finalDate = sale_date || new Date().toISOString().slice(0, 10);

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
        message: "Invalid sale date.",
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

    // Validate optional animal association
    let finalAnimalId = null;

    if (animal_id !== undefined && animal_id !== null && animal_id !== "") {
      if (!/^\d+$/.test(String(animal_id))) {
        return res.status(400).json({
          message: "Invalid animal ID.",
        });
      }

      const animalResult = await pool.query(
        `SELECT animal_id, farm_id, status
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

      if (Number(animal.farm_id) !== Number(targetFarmId)) {
        return res.status(400).json({
          message: "The animal does not belong to the selected farm.",
        });
      }

      if (animal.status !== "ACTIVE") {
        return res.status(400).json({
          message: "Sales cannot be associated with inactive animals.",
        });
      }

      finalAnimalId = animal_id;
    }

    // A sale and its income must succeed or fail together.
    const client = await pool.connect();
    let sale;

    try {
      await client.query("BEGIN");

      const incomeResult = await client.query(
        `INSERT INTO financial_transaction (
          farm_id,
          transaction_type,
          category,
          amount,
          transaction_date,
          description,
          recorded_by
        )
        VALUES ($1, 'INCOME', 'Sales', $2, $3, $4, $5)
        RETURNING *`,
        [
          targetFarmId,
          totalAmount,
          finalDate,
          getSaleIncomeDescription(product_description, buyer_name),
          req.user.user_id,
        ],
      );

      const saleResult = await client.query(
        `INSERT INTO sale (
          farm_id,
          transaction_id,
          animal_id,
          product_description,
          quantity,
          unit,
          unit_price,
          total_amount,
          buyer_name,
          sale_date,
          recorded_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *`,
        [
          targetFarmId,
          incomeResult.rows[0].transaction_id,
          finalAnimalId,
          product_description.trim(),
          quantity,
          unit.trim(),
          unit_price,
          totalAmount,
          buyer_name?.trim() || null,
          finalDate,
          req.user.user_id,
        ],
      );

      await client.query("COMMIT");
      sale = saleResult.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    // Audit log
    await logAudit({
      user_id: req.user.user_id,
      farm_id: targetFarmId,
      action: "SALE_CREATED",
      entity_name: "sale",
      entity_id: sale.sale_id,
      details: {
        product_description: sale.product_description,
        quantity: sale.quantity,
        total_amount: sale.total_amount,
        buyer_name: sale.buyer_name,
      },
      ip_address: req.ip,
    });

    res.status(201).json({
      message: "Sale recorded successfully.",
      sale,
    });
  } catch (error) {
    next(error);
  }
}
export async function updateSale(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid sale ID.",
      });
    }

    const existingResult = await pool.query(
      `SELECT *
       FROM sale
       WHERE sale_id = $1`,
      [id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        message: "Sale record not found.",
      });
    }

    const existing = existingResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(existing.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot update this sale.",
      });
    }

    const {
      animal_id,
      product_description,
      quantity,
      unit,
      unit_price,
      buyer_name,
      sale_date,
    } = req.body;

    const finalDescription = product_description === undefined
      ? existing.product_description
      : product_description;

    if (
      typeof finalDescription !== "string" ||
      !finalDescription.trim() ||
      finalDescription.trim().length > 180
    ) {
      return res.status(400).json({
        message: "Product description is required and must not exceed 180 characters.",
      });
    }

    const finalQuantity = quantity === undefined
      ? existing.quantity
      : quantity;

    if (
      !/^\d{1,8}(\.\d{1,2})?$/.test(String(finalQuantity)) ||
      !Number.isFinite(Number(finalQuantity)) ||
      Number(finalQuantity) <= 0
    ) {
      return res.status(400).json({
        message: "Quantity must be a positive number with up to two decimal places.",
      });
    }

    const finalUnit = unit === undefined
      ? existing.unit
      : unit;

    if (
      typeof finalUnit !== "string" ||
      !finalUnit.trim() ||
      finalUnit.trim().length > 30
    ) {
      return res.status(400).json({
        message: "Unit is required and must not exceed 30 characters.",
      });
    }

    const finalUnitPrice = unit_price === undefined
      ? existing.unit_price
      : unit_price;

    if (
      !/^\d{1,10}(\.\d{1,2})?$/.test(String(finalUnitPrice)) ||
      !Number.isFinite(Number(finalUnitPrice)) ||
      Number(finalUnitPrice) < 0
    ) {
      return res.status(400).json({
        message: "Unit price must be a valid non-negative amount with up to two decimal places.",
      });
    }

    const totalAmount = Number(
      (Number(finalQuantity) * Number(finalUnitPrice)).toFixed(2)
    );

    if (!Number.isFinite(totalAmount) || totalAmount > 9999999999.99) {
      return res.status(400).json({
        message: "Calculated total amount exceeds the allowed limit.",
      });
    }

    const finalBuyerName = buyer_name === undefined
      ? existing.buyer_name
      : buyer_name === null || buyer_name === ""
        ? null
        : buyer_name;

    if (
      finalBuyerName !== null &&
      (typeof finalBuyerName !== "string" ||
        finalBuyerName.trim().length > 150)
    ) {
      return res.status(400).json({
        message: "Buyer name must not exceed 150 characters.",
      });
    }

    const finalDate = sale_date === undefined
      ? String(existing.sale_date).slice(0, 10)
      : sale_date;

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
        message: "Invalid sale date.",
      });
    }

    // Preserve existing animal association unless explicitly changed
    const finalAnimalId = animal_id === undefined
      ? existing.animal_id
      : animal_id === null || animal_id === ""
        ? null
        : animal_id;

    if (finalAnimalId !== null) {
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
          message: "The animal does not belong to this farm.",
        });
      }

      if (animal.status !== "ACTIVE") {
        return res.status(400).json({
          message: "Sales cannot be associated with inactive animals.",
        });
      }
    }

    const client = await pool.connect();
    let updated;

    try {
      await client.query("BEGIN");

      let transactionId = existing.transaction_id;
      const incomeDescription = getSaleIncomeDescription(
        finalDescription,
        finalBuyerName,
      );

      if (transactionId) {
        await client.query(
          `UPDATE financial_transaction
           SET transaction_type = 'INCOME',
               category = 'Sales',
               amount = $1,
               transaction_date = $2,
               description = $3
           WHERE transaction_id = $4`,
          [totalAmount, finalDate, incomeDescription, transactionId],
        );
      } else {
        const incomeResult = await client.query(
          `INSERT INTO financial_transaction (
            farm_id,
            transaction_type,
            category,
            amount,
            transaction_date,
            description,
            recorded_by
          )
          VALUES ($1, 'INCOME', 'Sales', $2, $3, $4, $5)
          RETURNING transaction_id`,
          [
            existing.farm_id,
            totalAmount,
            finalDate,
            incomeDescription,
            req.user.user_id,
          ],
        );
        transactionId = incomeResult.rows[0].transaction_id;
      }

      const result = await client.query(
        `UPDATE sale
         SET transaction_id = $1,
             animal_id = $2,
             product_description = $3,
             quantity = $4,
             unit = $5,
             unit_price = $6,
             total_amount = $7,
             buyer_name = $8,
             sale_date = $9
         WHERE sale_id = $10
         RETURNING *`,
        [
          transactionId,
          finalAnimalId,
          finalDescription.trim(),
          finalQuantity,
          finalUnit.trim(),
          finalUnitPrice,
          totalAmount,
          finalBuyerName?.trim() || null,
          finalDate,
          id,
        ],
      );

      await client.query("COMMIT");
      updated = result.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "SALE_UPDATED",
      entity_name: "sale",
      entity_id: id,
      details: {
        previous: {
          quantity: existing.quantity,
          unit_price: existing.unit_price,
          total_amount: existing.total_amount,
        },
        updated: {
          quantity: updated.quantity,
          unit_price: updated.unit_price,
          total_amount: updated.total_amount,
        },
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Sale updated successfully.",
      sale: updated,
    });
  } catch (error) {
    next(error);
  }
}
export async function deleteSale(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid sale ID.",
      });
    }

    const client = await pool.connect();
    let deleted;

    try {
      await client.query("BEGIN");

      const result = await client.query(
        `DELETE FROM sale
         WHERE sale_id = $1
           AND (
             $2 = 'ADMINISTRATOR'
             OR farm_id = $3
           )
         RETURNING *`,
        [id, req.user.role, req.user.farm_id ?? null],
      );

      if (result.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({
          message: "Sale record not found or you do not have permission to delete it.",
        });
      }

      deleted = result.rows[0];

      if (deleted.transaction_id) {
        await client.query(
          "DELETE FROM financial_transaction WHERE transaction_id = $1",
          [deleted.transaction_id],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    await logAudit({
      user_id: req.user.user_id,
      farm_id: deleted.farm_id,
      action: "SALE_DELETED",
      entity_name: "sale",
      entity_id: id,
      details: {
        product_description: deleted.product_description,
        quantity: deleted.quantity,
        total_amount: deleted.total_amount,
        buyer_name: deleted.buyer_name,
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Sale deleted successfully.",
      sale: deleted,
    });
  } catch (error) {
    next(error);
  }
}
export async function getSalesSummary(req, res, next) {
  try {
    const { farm_id, start_date, end_date } = req.query;

    const conditions = [];
    const values = [];

    const addCondition = (condition, value) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    // Apply farm-level access control
    if (req.user.role === "ADMINISTRATOR") {
      if (farm_id !== undefined) {
        if (!/^\d+$/.test(farm_id)) {
          return res.status(400).json({
            message: "Invalid farm ID.",
          });
        }

        addCondition("s.farm_id = ?", farm_id);
      }
    } else {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addCondition("s.farm_id = ?", req.user.farm_id);
    }

    // Validate dates
    const isValidDate = (date) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (start_date !== undefined) {
      if (!isValidDate(start_date)) {
        return res.status(400).json({
          message: "Invalid start date.",
        });
      }

      addCondition("s.sale_date >= ?", start_date);
    }

    if (end_date !== undefined) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addCondition("s.sale_date <= ?", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    // Overall sales summary
    const summaryResult = await pool.query(
      `SELECT
         COALESCE(SUM(s.total_amount), 0) AS total_revenue,
         COUNT(s.sale_id)::INTEGER AS total_sales,
         COALESCE(AVG(s.total_amount), 0) AS average_sale_value
       FROM sale s
       ${whereClause}`,
      values
    );

    // Revenue grouped by product
    const productResult = await pool.query(
      `SELECT
         s.product_description,
         COUNT(s.sale_id)::INTEGER AS number_of_sales,
         COALESCE(SUM(s.total_amount), 0) AS total_revenue
       FROM sale s
       ${whereClause}
       GROUP BY s.product_description
       ORDER BY total_revenue DESC`,
      values
    );

    res.status(200).json({
      summary: summaryResult.rows[0],
      product_breakdown: productResult.rows,
    });
  } catch (error) {
    next(error);
  }
}
export async function getSalesAnalytics(req, res, next) {
  try {
    const { farm_id, start_date, end_date } = req.query;

    const conditions = [];
    const values = [];

    const addCondition = (condition, value) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    // Apply farm-level access control
    if (req.user.role === "ADMINISTRATOR") {
      if (farm_id !== undefined) {
        if (!/^\d+$/.test(farm_id)) {
          return res.status(400).json({
            message: "Invalid farm ID.",
          });
        }

        addCondition("s.farm_id = ?", farm_id);
      }
    } else {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addCondition("s.farm_id = ?", req.user.farm_id);
    }

    // Validate dates
    const isValidDate = (date) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (start_date !== undefined) {
      if (!isValidDate(start_date)) {
        return res.status(400).json({
          message: "Invalid start date.",
        });
      }

      addCondition("s.sale_date >= ?", start_date);
    }

    if (end_date !== undefined) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addCondition("s.sale_date <= ?", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const result = await pool.query(
      `SELECT
         TO_CHAR(DATE_TRUNC('month', s.sale_date), 'YYYY-MM') AS month,
         COALESCE(SUM(s.total_amount), 0) AS total_revenue,
         COUNT(s.sale_id)::INTEGER AS total_sales,
         COALESCE(AVG(s.total_amount), 0) AS average_sale_value
       FROM sale s
       ${whereClause}
       GROUP BY DATE_TRUNC('month', s.sale_date)
       ORDER BY DATE_TRUNC('month', s.sale_date) ASC`,
      values
    );

    res.status(200).json({
      analytics: result.rows,
    });
  } catch (error) {
    next(error);
  }
}