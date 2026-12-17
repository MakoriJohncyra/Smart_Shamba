import { pool } from "../config/db.js";

export async function logAudit({
  user_id,
  farm_id,
  action,
  entity_name,
  entity_id,
  details = {},
  ip_address = null,
}) {
  try {
    await pool.query(
      `INSERT INTO audit_log (
        user_id,
        farm_id,
        action,
        entity_name,
        entity_id,
        details,
        ip_address
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        user_id ?? null,
        farm_id ?? null,
        action,
        entity_name ?? null,
        entity_id ?? null,
        JSON.stringify(details),
        ip_address,
      ],
    );
  } catch (error) {
    console.error("Audit logging failed:", error.message);
  }
}
