import pg from "pg";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: false }
    : false
});

const REQUIRED_COLUMNS = {
  animal: ["death_date", "cause_of_death", "death_notes"],
  vaccination_record: [
    "vaccination_record_id",
    "vaccination_date",
    "next_due_date",
    "administered_by",
    "batch_number",
    "notes",
  ],
  sale: ["transaction_id"],
  feed_record: ["transaction_id"],
  notification: ["event_type", "due_date", "event_key"],
};

// Read-only startup guard: fail clearly instead of exposing missing-column 500s.
export async function verifyRequiredSchema() {
  const result = await pool.query(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = ANY($1::text[])`,
    [Object.keys(REQUIRED_COLUMNS)],
  );

  const present = new Set(
    result.rows.map((row) => `${row.table_name}.${row.column_name}`),
  );
  const missing = Object.entries(REQUIRED_COLUMNS).flatMap(
    ([table, columns]) => columns
      .filter((column) => !present.has(`${table}.${column}`))
      .map((column) => `${table}.${column}`),
  );

  if (missing.length > 0) {
    const error = new Error(
      `Database schema is missing required columns: ${missing.join(", ")}. ` +
      "Apply the pending Smart Shamba migrations before starting the server.",
    );
    error.code = "SMART_SHAMBA_SCHEMA_OUTDATED";
    throw error;
  }

  return { verified: true };
}
