import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import fs from "fs";
import authRoutes from "./routes/auth.js";
import scanRoutes from "./routes/scans.js";
import analysisRoutes from "./routes/analysis.js";
import reportRoutes from "./routes/reports.js";
import dashboardRoutes from "./routes/dashboard.js";
import predictRoutes from "./routes/predict.js";
import patientRoutes from "./routes/patients.js";
import { seedDatabase } from "./data/seed.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 3001;
let databaseReady = false;

const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const allowed =
      origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:") ||
      origin === process.env.FRONTEND_URL;
    return callback(null, allowed);
  },
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Uploaded medical images are served by the authenticated scan-image route only.

app.get("/health", (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  const ready = databaseReady && connected;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ok" : "degraded",
    database: connected ? "connected" : "disconnected",
    message: ready ? "CT Scan API is ready" : "Database is not ready",
  });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/scans", scanRoutes);
app.use("/api/v1/analysis", analysisRoutes);
app.use("/api/v1/reports", reportRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/predict", predictRoutes);
app.use("/api/v1/patients", patientRoutes);
app.use("/api/predict", predictRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, error: "Route not found" });
});
app.use((err, req, res, next) => {
  console.error("Error:", err);
  res.status(err.status || 500).json({
    success: false,
    error: err.message || "Internal server error",
  });
});

export async function startServer() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGO_URL;
  if (!mongoUri) throw new Error("MONGO_URI or MONGO_URL must be configured before starting the API.");

  try {
    await mongoose.connect(mongoUri);
    console.log("📡 MongoDB connected");
    await seedDatabase();
    databaseReady = true;

    return app.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`📡 API available at http://localhost:${PORT}/api/v1`);
    });
  } catch (error) {
    databaseReady = false;
    await mongoose.disconnect().catch(() => {});
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startServer().catch((error) => {
    console.error("❌ Backend startup failed:", error);
    process.exitCode = 1;
  });
}

export default app;
