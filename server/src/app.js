import express from "express";
import cors from "cors";
import animalImageRoutes from "./routes/animal-image.routes.js";
import pdfRoutes from "./routes/pdf.routes.js";
import authRoutes from "./routes/auth.routes.js";
import farmRoutes from "./routes/farm.routes.js";
import animalRoutes from "./routes/animal.routes.js";
import milkRoutes from "./routes/milk.routes.js";
import feedRoutes from "./routes/feed.routes.js";
import breedingRoutes from "./routes/breeding.routes.js";
import calfRoutes from "./routes/calf.routes.js";
import healthRoutes from "./routes/health.routes.js";
import vaccinationRoutes from "./routes/vaccination.routes.js";
import growthRoutes from "./routes/growth.routes.js";
import financeRoutes from "./routes/finance.routes.js";
import salesRoutes from "./routes/sales.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import reportRoutes from "./routes/reports.routes.js";
import excelRoutes from "./routes/excel.routes.js";
import userRoutes from "./routes/user.routes.js";
import staffRoutes from "./routes/staff.routes.js";
import supportRoutes from "./routes/support.routes.js";
import { syncNotificationsAfterFarmWrite } from "./services/notification.service.js";
import {
  apiErrorHandler,
  apiNotFound,
} from "./middleware/error.mildware.js";

const app = express();

// CORS configuration
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
  }),
);

// Request parsing
app.use(express.json({ limit: "10mb" }));

// Generate due in-app alerts after relevant farm records change successfully.
app.use(syncNotificationsAfterFarmWrite);

// API Routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/farms", farmRoutes);
app.use("/api/v1/animals", animalRoutes);
app.use("/api/v1/milk", milkRoutes);
app.use("/api/v1/feed", feedRoutes);
app.use("/api/v1/breeding", breedingRoutes);
app.use("/api/v1/calves", calfRoutes);
app.use("/api/v1/health", healthRoutes);
app.use("/api/v1/vaccinations", vaccinationRoutes);
app.use("/api/v1/growth", growthRoutes);
app.use("/api/v1/finance", financeRoutes);
app.use("/api/v1/sales", salesRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/reports", reportRoutes);
app.use("/api/v1/excel", excelRoutes);
app.use("/api/v1/animal-images", animalImageRoutes);
app.use("/api/v1/pdf", pdfRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/staff", staffRoutes);
app.use("/api/v1/support", supportRoutes);

// Welcome route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to Smart Shamba API",
    version: "1.0.0",
    status: "Running",
  });
});

// API status check
app.get("/api/v1/status", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Smart Shamba API is operational",
  });
});

app.use("/api/v1", apiNotFound);
app.use(apiErrorHandler);

export default app;
