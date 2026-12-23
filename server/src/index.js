
import "dotenv/config";
import app from "./app.js";
import { pool, verifyRequiredSchema } from "./config/db.js";

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await pool.query("SELECT 1");
    await verifyRequiredSchema();

    console.log("PostgreSQL connected and required schema verified");

    app.listen(PORT, () => {
      console.log(`Smart Shamba API running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

startServer();
