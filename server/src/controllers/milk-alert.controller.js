import { pool } from "../config/db.js";
import {
  YIELD_DROP_RULE,
  detectYieldDrops,
  getYieldDropWindow,
  toDateString,
} from "../services/decision-support.service.js";

export async function getMilkYieldAlerts(req, res, next) {
  try {
    const { role, farm_id } = req.user;
    const { animal_id } = req.query;

    if (animal_id && (!/^\d+$/.test(animal_id) || Number(animal_id) <= 0)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID",
      });
    }

    if (role !== "ADMINISTRATOR" && !farm_id) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to a farm",
      });
    }

    const asOf = toDateString();
    const window = getYieldDropWindow(asOf);
    const values = [window.startDate, window.endDate];
    const conditions = [
      "m.record_date >= $1::date",
      "m.record_date <= $2::date",
      "a.status = 'ACTIVE'",
    ];

    if (role !== "ADMINISTRATOR") {
      values.push(farm_id);
      conditions.push(`a.farm_id = $${values.length}`);
    }

    if (animal_id) {
      values.push(animal_id);
      conditions.push(`a.animal_id = $${values.length}`);
    }

    const result = await pool.query(
      `SELECT
         a.animal_id,
         a.tag_number,
         a.name AS animal_name,
         m.record_date,
         SUM(m.quantity_litres) AS total_litres
       FROM milk_record m
       JOIN animal a ON a.animal_id = m.animal_id
       WHERE ${conditions.join(" AND ")}
       GROUP BY a.animal_id, a.tag_number, a.name, m.record_date
       ORDER BY a.animal_id, m.record_date`,
      values,
    );

    const alerts = detectYieldDrops(result.rows, asOf);

    return res.status(200).json({
      success: true,
      rule: {
        ...YIELD_DROP_RULE,
        description:
          "Average daily yield over the latest 3 days is at least 20% below the preceding 7-day baseline. At least 2 recent and 3 baseline recording days are required.",
      },
      window: {
        start_date: window.startDate,
        recent_start_date: window.recentStartDate,
        end_date: window.endDate,
      },
      animals_with_records: new Set(
        result.rows.map((record) => record.animal_id),
      ).size,
      count: alerts.length,
      alerts,
    });
  } catch (error) {
    next(error);
  }
}
