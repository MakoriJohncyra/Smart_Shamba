
import { pool } from "../config/db.js";

export async function getFarmOverview(req, res, next) {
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

        addCondition("f.farm_id = ?", farm_id);
      }
    } else {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addCondition("f.farm_id = ?", req.user.farm_id);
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

      addCondition("f.created_at >= ?::date", start_date);
    }

    if (end_date !== undefined) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addCondition("f.created_at < (?::date + INTERVAL '1 day')", end_date);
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
         f.farm_id,
         f.farm_name,

         (
           SELECT COUNT(*)
           FROM animal a
           WHERE a.farm_id = f.farm_id
         )::INTEGER AS total_animals,

         (
           SELECT COUNT(*)
           FROM animal a
           WHERE a.farm_id = f.farm_id
             AND a.status = 'ACTIVE'
         )::INTEGER AS active_animals,

         (
           SELECT COUNT(*)
           FROM animal a
           WHERE a.farm_id = f.farm_id
             AND a.sex = 'MALE'
         )::INTEGER AS male_animals,

         (
           SELECT COUNT(*)
           FROM animal a
           WHERE a.farm_id = f.farm_id
             AND a.sex = 'FEMALE'
         )::INTEGER AS female_animals,

         (
           SELECT COALESCE(SUM(m.quantity_litres), 0)
           FROM milk_record m
           JOIN animal a ON a.animal_id = m.animal_id
           WHERE a.farm_id = f.farm_id
             AND ($${values.length + 1}::date IS NULL OR m.record_date >= $${values.length + 1})
             AND ($${values.length + 2}::date IS NULL OR m.record_date <= $${values.length + 2})
         ) AS total_milk_production,

         (
           SELECT COALESCE(SUM(fr.cost), 0)
           FROM feed_record fr
           WHERE fr.farm_id = f.farm_id
             AND ($${values.length + 1}::date IS NULL OR fr.recorded_at::date >= $${values.length + 1})
             AND ($${values.length + 2}::date IS NULL OR fr.recorded_at::date <= $${values.length + 2})
         ) AS total_feed_expenditure,

         (
           SELECT COALESCE(SUM(ft.amount), 0)
           FROM financial_transaction ft
           WHERE ft.farm_id = f.farm_id
             AND ft.transaction_type = 'INCOME'
             AND ($${values.length + 1}::date IS NULL OR ft.transaction_date >= $${values.length + 1})
             AND ($${values.length + 2}::date IS NULL OR ft.transaction_date <= $${values.length + 2})
         ) AS total_income,

         (
           SELECT COALESCE(SUM(ft.amount), 0)
           FROM financial_transaction ft
           WHERE ft.farm_id = f.farm_id
             AND ft.transaction_type = 'EXPENSE'
             AND ($${values.length + 1}::date IS NULL OR ft.transaction_date >= $${values.length + 1})
             AND ($${values.length + 2}::date IS NULL OR ft.transaction_date <= $${values.length + 2})
         ) AS total_expenses,

         (
           SELECT COALESCE(SUM(s.total_amount), 0)
           FROM sale s
           WHERE s.farm_id = f.farm_id
             AND ($${values.length + 1}::date IS NULL OR s.sale_date >= $${values.length + 1})
             AND ($${values.length + 2}::date IS NULL OR s.sale_date <= $${values.length + 2})
         ) AS total_sales_revenue

       FROM farm f
       ${whereClause}
       ORDER BY f.farm_id`,
      [
        ...values,
        start_date ?? null,
        end_date ?? null,
      ]
    );

    res.status(200).json({
      farm_overview: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAnimalPopulationReport(req, res, next) {
  try {
    const { farm_id, species, status } = req.query;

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

        addCondition("a.farm_id = ?", farm_id);
      }
    } else {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addCondition("a.farm_id = ?", req.user.farm_id);
    }

    // Filter by species
    if (species !== undefined) {
      if (typeof species !== "string" || !species.trim()) {
        return res.status(400).json({
          message: "Invalid species filter.",
        });
      }

      addCondition("a.species ILIKE ?", `%${species.trim()}%`);
    }

    // Filter by status
    if (status !== undefined) {
      const validStatuses = ["ACTIVE", "INACTIVE"];

      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          message: "Status must be ACTIVE or INACTIVE.",
        });
      }

      addCondition("a.status = ?", status);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    // Overall population summary
    const summaryResult = await pool.query(
      `SELECT
         COUNT(*)::INTEGER AS total_animals,
         COUNT(*) FILTER (WHERE a.status = 'ACTIVE')::INTEGER AS active_animals,
         COUNT(*) FILTER (WHERE a.status = 'INACTIVE')::INTEGER AS inactive_animals,
         COUNT(*) FILTER (WHERE a.sex = 'MALE')::INTEGER AS male_animals,
         COUNT(*) FILTER (WHERE a.sex = 'FEMALE')::INTEGER AS female_animals,
         COUNT(*) FILTER (WHERE a.sex = 'UNKNOWN')::INTEGER AS unknown_sex
       FROM animal a
       ${whereClause}`,
      values
    );

    // Population grouped by species
    const speciesResult = await pool.query(
      `SELECT
         a.species,
         COUNT(*)::INTEGER AS total_animals
       FROM animal a
       ${whereClause}
       GROUP BY a.species
       ORDER BY total_animals DESC`,
      values
    );

    // Population grouped by breed
    const breedResult = await pool.query(
      `SELECT
         COALESCE(a.breed, 'Unspecified') AS breed,
         COUNT(*)::INTEGER AS total_animals
       FROM animal a
       ${whereClause}
       GROUP BY a.breed
       ORDER BY total_animals DESC`,
      values
    );

    // Population grouped by sex
    const sexResult = await pool.query(
      `SELECT
         a.sex,
         COUNT(*)::INTEGER AS total_animals
       FROM animal a
       ${whereClause}
       GROUP BY a.sex
       ORDER BY total_animals DESC`,
      values
    );

    res.status(200).json({
      summary: summaryResult.rows[0],
      species_breakdown: speciesResult.rows,
      breed_breakdown: breedResult.rows,
      sex_breakdown: sexResult.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMilkProductionReport(req, res, next) {
  try {
    const {
      farm_id,
      animal_id,
      start_date,
      end_date,
      session,
    } = req.query;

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

        addCondition("a.farm_id = ?", farm_id);
      }
    } else {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addCondition("a.farm_id = ?", req.user.farm_id);
    }

    // Filter by animal
    if (animal_id !== undefined) {
      if (!/^\d+$/.test(animal_id)) {
        return res.status(400).json({
          message: "Invalid animal ID.",
        });
      }

      addCondition("m.animal_id = ?", animal_id);
    }

    // Filter by session
    if (session !== undefined) {
      if (typeof session !== "string" || !session.trim()) {
        return res.status(400).json({
          message: "Invalid session filter.",
        });
      }

      addCondition("m.session = ?", session.trim());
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

      addCondition("m.record_date >= ?", start_date);
    }

    if (end_date !== undefined) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addCondition("m.record_date <= ?", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    // Overall milk production summary
    const summaryResult = await pool.query(
      `SELECT
         COALESCE(SUM(m.quantity_litres), 0) AS total_production_litres,
         COUNT(m.milk_record_id)::INTEGER AS total_records,
         COALESCE(AVG(m.quantity_litres), 0) AS average_production_per_record
       FROM milk_record m
       JOIN animal a ON a.animal_id = m.animal_id
       ${whereClause}`,
      values
    );

    // Production grouped by animal
    const animalResult = await pool.query(
      `SELECT
         a.animal_id,
         a.tag_number,
         a.name AS animal_name,
         COALESCE(SUM(m.quantity_litres), 0) AS total_production_litres,
         COUNT(m.milk_record_id)::INTEGER AS total_records,
         COALESCE(AVG(m.quantity_litres), 0) AS average_production_litres
       FROM milk_record m
       JOIN animal a ON a.animal_id = m.animal_id
       ${whereClause}
       GROUP BY a.animal_id, a.tag_number, a.name
       ORDER BY total_production_litres DESC`,
      values
    );

    // Production grouped by session
    const sessionResult = await pool.query(
      `SELECT
         m.session,
         COALESCE(SUM(m.quantity_litres), 0) AS total_production_litres,
         COUNT(m.milk_record_id)::INTEGER AS total_records
       FROM milk_record m
       JOIN animal a ON a.animal_id = m.animal_id
       ${whereClause}
       GROUP BY m.session
       ORDER BY total_production_litres DESC`,
      values
    );

    // Daily production trend
    const dailyResult = await pool.query(
      `SELECT
         m.record_date,
         COALESCE(SUM(m.quantity_litres), 0) AS total_production_litres,
         COUNT(m.milk_record_id)::INTEGER AS total_records
       FROM milk_record m
       JOIN animal a ON a.animal_id = m.animal_id
       ${whereClause}
       GROUP BY m.record_date
       ORDER BY m.record_date ASC`,
      values
    );

    res.status(200).json({
      summary: summaryResult.rows[0],
      animal_breakdown: animalResult.rows,
      session_breakdown: sessionResult.rows,
      daily_trends: dailyResult.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getFeedConsumptionReport(req, res, next) {
  try {
    const {
      farm_id,
      animal_id,
      feed_type,
      start_date,
      end_date,
    } = req.query;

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

        addCondition("fr.farm_id = ?", farm_id);
      }
    } else {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      addCondition("fr.farm_id = ?", req.user.farm_id);
    }

    // Filter by animal
    if (animal_id !== undefined) {
      if (!/^\d+$/.test(animal_id)) {
        return res.status(400).json({
          message: "Invalid animal ID.",
        });
      }

      addCondition("fr.animal_id = ?", animal_id);
    }

    // Filter by feed type
    if (feed_type !== undefined) {
      if (typeof feed_type !== "string" || !feed_type.trim()) {
        return res.status(400).json({
          message: "Invalid feed type.",
        });
      }

      addCondition("fr.feed_type ILIKE ?", `%${feed_type.trim()}%`);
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

      addCondition("fr.recorded_at::date >= ?", start_date);
    }

    if (end_date !== undefined) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addCondition("fr.recorded_at::date <= ?", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    // Overall feed consumption summary
    const summaryResult = await pool.query(
      `SELECT
         COUNT(fr.feed_record_id)::INTEGER AS total_records,
         COALESCE(SUM(fr.cost), 0) AS total_feed_expenditure,
         COUNT(DISTINCT fr.feed_type)::INTEGER AS feed_types_used
       FROM feed_record fr
       ${whereClause}`,
      values
    );

    // Feed consumption grouped by feed type
    const feedTypeResult = await pool.query(
      `SELECT
         fr.feed_type,
         fr.unit,
         COALESCE(SUM(fr.quantity), 0) AS total_quantity,
         COALESCE(SUM(fr.cost), 0) AS total_expenditure,
         COUNT(fr.feed_record_id)::INTEGER AS total_records
       FROM feed_record fr
       ${whereClause}
       GROUP BY fr.feed_type, fr.unit
       ORDER BY total_expenditure DESC`,
      values
    );

    // Feed consumption grouped by animal
    const animalResult = await pool.query(
      `SELECT
         fr.animal_id,
         a.tag_number,
         a.name AS animal_name,
         fr.feed_type,
         fr.unit,
         COALESCE(SUM(fr.quantity), 0) AS total_quantity,
         COALESCE(SUM(fr.cost), 0) AS total_expenditure
       FROM feed_record fr
       LEFT JOIN animal a ON a.animal_id = fr.animal_id
       ${whereClause}
       GROUP BY
         fr.animal_id,
         a.tag_number,
         a.name,
         fr.feed_type,
         fr.unit
       ORDER BY total_expenditure DESC`,
      values
    );

    // Feed consumption grouped by unit
    const unitResult = await pool.query(
      `SELECT
         fr.unit,
         COALESCE(SUM(fr.quantity), 0) AS total_quantity,
         COALESCE(SUM(fr.cost), 0) AS total_expenditure
       FROM feed_record fr
       ${whereClause}
       GROUP BY fr.unit
       ORDER BY total_expenditure DESC`,
      values
    );

    // Daily feed expenditure trends
    const dailyResult = await pool.query(
      `SELECT
         fr.recorded_at::date AS recorded_date,
         COALESCE(SUM(fr.quantity), 0) AS total_quantity,
         COALESCE(SUM(fr.cost), 0) AS total_expenditure,
         COUNT(fr.feed_record_id)::INTEGER AS total_records
       FROM feed_record fr
       ${whereClause}
       GROUP BY fr.recorded_at::date
       ORDER BY recorded_date ASC`,
      values
    );

    res.status(200).json({
      summary: summaryResult.rows[0],
      feed_type_breakdown: feedTypeResult.rows,
      animal_breakdown: animalResult.rows,
      unit_breakdown: unitResult.rows,
      daily_trends: dailyResult.rows,
    });
  } catch (error) {
    next(error);
  }
}
export const getHealthVaccinationReport = async (req, res, next) => {
  try {
    const {
      farm_id,
      animal_id,
      start_date,
      end_date,
    } = req.query;

    const values = [];
    const conditions = [];

    // Farm access control
    if (req.user.role === "ADMINISTRATOR") {
      if (farm_id) {
        values.push(farm_id);
        conditions.push(`a.farm_id = $${values.length}`);
      }
    } else {
      if (!req.user.farm_id) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to a farm.",
        });
      }

      values.push(req.user.farm_id);
      conditions.push(`a.farm_id = $${values.length}`);
    }

    if (animal_id) {
      values.push(animal_id);
      conditions.push(`a.animal_id = $${values.length}`);
    }

    if (start_date) {
      values.push(start_date);
      conditions.push(`h.visit_date >= $${values.length}::date`);
    }

    if (end_date) {
      values.push(end_date);
      conditions.push(`h.visit_date <= $${values.length}::date`);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    // Health summary
    const healthSummary = await pool.query(
      `
      SELECT
        COUNT(h.health_record_id)::int AS total_health_records,
        COUNT(DISTINCT h.animal_id)::int AS animals_treated,
        COUNT(*) FILTER (
          WHERE h.follow_up_date IS NOT NULL
        )::int AS records_with_follow_up
      FROM health_record h
      JOIN animal a ON h.animal_id = a.animal_id
      ${whereClause}
      `,
      values
    );

    // Common diagnoses
    const diagnoses = await pool.query(
      `
      SELECT
        COALESCE(h.diagnosis, 'Not specified') AS diagnosis,
        COUNT(*)::int AS record_count
      FROM health_record h
      JOIN animal a ON h.animal_id = a.animal_id
      ${whereClause}
      GROUP BY h.diagnosis
      ORDER BY record_count DESC
      LIMIT 10
      `,
      values
    );

    // Common treatments
    const treatments = await pool.query(
      `
      SELECT
        COALESCE(h.treatment, 'Not specified') AS treatment,
        COUNT(*)::int AS record_count
      FROM health_record h
      JOIN animal a ON h.animal_id = a.animal_id
      ${whereClause}
      GROUP BY h.treatment
      ORDER BY record_count DESC
      LIMIT 10
      `,
      values
    );

    // Vaccination summary
    const vaccinationValues = [...values];
    const vaccinationConditions = [...conditions];

    // Replace health date filters with vaccination date filters
    vaccinationConditions.forEach((condition, index) => {
      if (condition.includes("h.visit_date")) {
        vaccinationConditions[index] = condition
          .replace("h.visit_date", "v.vaccination_date");
      }
    });

    const vaccinationWhereClause = vaccinationConditions.length
      ? `WHERE ${vaccinationConditions.join(" AND ")}`
      : "";

    const vaccinationSummary = await pool.query(
      `
      SELECT
        COUNT(v.vaccination_record_id)::int AS total_vaccinations,
        COUNT(*) FILTER (
          WHERE v.next_due_date < CURRENT_DATE
        )::int AS overdue_vaccinations,
        COUNT(*) FILTER (
          WHERE v.next_due_date >= CURRENT_DATE
          AND v.next_due_date <= CURRENT_DATE + INTERVAL '30 days'
        )::int AS upcoming_vaccinations
      FROM vaccination_record v
      JOIN animal a ON v.animal_id = a.animal_id
      ${vaccinationWhereClause}
      `,
      vaccinationValues
    );

    // Vaccinations by vaccine
    const vaccineBreakdown = await pool.query(
      `
      SELECT
        v.vaccine_name,
        COUNT(*)::int AS vaccination_count
      FROM vaccination_record v
      JOIN animal a ON v.animal_id = a.animal_id
      ${vaccinationWhereClause}
      GROUP BY v.vaccine_name
      ORDER BY vaccination_count DESC
      `,
      vaccinationValues
    );

    res.status(200).json({
      success: true,
      data: {
        health_summary: healthSummary.rows[0],
        common_diagnoses: diagnoses.rows,
        common_treatments: treatments.rows,
        vaccination_summary: vaccinationSummary.rows[0],
        vaccine_breakdown: vaccineBreakdown.rows,
      },
    });
  } catch (error) {
    next(error);
  }
};
