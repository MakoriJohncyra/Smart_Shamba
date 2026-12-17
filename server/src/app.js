import authRoutes from "./routes/auth.routes.js";
import express from "express";
import cors from "cors";

const app = express();

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173"
}));

app.use(express.json());
app.use("/api/v1/auth", authRoutes);
// Welcome route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to Smart Shamba API",
    version: "1.0.0",
    status: "Running"
  });
});

// Health check
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Smart Shamba API is operational"
  });
});

export default app;
