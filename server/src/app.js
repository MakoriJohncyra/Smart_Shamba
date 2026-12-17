import feedRoutes from "./routes/feed.routes.js";
import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth.routes.js";
import farmRoutes from "./routes/farm.routes.js";
import animalRoutes from "./routes/animal.routes.js";
import milkRoutes from "./routes/milk.routes.js";

const app = express();

// Middleware
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
  }),
);

app.use(express.json());

// API Routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/farms", farmRoutes);
app.use("/api/v1/animals", animalRoutes);
app.use("/api/v1/milk", milkRoutes);
app.use("/api/v1/feed", feedRoutes);
// Welcome route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to Smart Shamba API",
    version: "1.0.0",
    status: "Running",
  });
});

// Health check
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Smart Shamba API is operational",
  });
});

export default app;
