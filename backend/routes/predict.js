import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { v4 as uuidv4 } from "uuid";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import Patient from "../models/Patient.js";
import Scan from "../models/Scan.js";
import AnalysisResult from "../models/AnalysisResult.js";
import { validatePredictionPayload } from "../utils/prediction.js";

const router = express.Router();

// Configure disk storage for Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = "uploads/";
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + "-" + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB limit
  fileFilter: (req, file, callback) => {
    if (!file.mimetype.startsWith("image/")) {
      return callback(new Error("Only image uploads are supported"));
    }
    callback(null, true);
  },
});

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

router.post("/", authenticateToken, requireRole("doctor", "radiologist", "admin", "patient"), upload.single("image"), async (req, res) => {
  let keepUploadedFile = false;
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: "Image file is required",
      });
    }

    // req.user is guaranteed by authenticateToken middleware
    const user = req.user;
    
    // Patients may only create scans for their own linked patient record.
    // Never trust a patientId supplied in the multipart request body.
    let patient = null;
    if (user.role === "patient") {
      if (user.patientId) {
        patient = await Patient.findById(user.patientId);
      } else if (user.email) {
        patient = await Patient.findOne({ email: user.email.toLowerCase().trim() });
      }
    } else {
      if (!req.body.patientId) {
        return res.status(400).json({
          success: false,
          error: "Please provide a patientId when uploading a scan.",
        });
      }
      patient = await Patient.findById(req.body.patientId);
    }

    if (!patient) {
      return res.status(404).json({
        success: false,
        error: user.role === "patient"
          ? "Patient profile not found for this account."
          : "Patient not found.",
      });
    }

    // Read saved file from disk to forward to Python ML service
    const fileBuffer = await fs.promises.readFile(req.file.path);
    const formData = new FormData();
    const blob = new Blob([fileBuffer], { type: req.file.mimetype });
    formData.append("image", blob, req.file.filename);

    const response = await fetch(`${ML_SERVICE_URL}/predict`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(60_000),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        error: data?.detail || data?.error || "Prediction service failed",
      });
    }

    try {
      validatePredictionPayload(data);
    } catch (error) {
      return res.status(502).json({ success: false, error: error.message });
    }

    const now = new Date();
    let newScan;
    let newResult;
    const session = await Scan.startSession();

    try {
      await session.withTransaction(async () => {
        // Create scan and result atomically.
    const newScan = new Scan({
      patientId: patient._id,
      uploadedBy: user.id,
      status: "completed",
      imageUrls: [`/uploads/${req.file.filename}`],
      thumbnailUrl: `/uploads/${req.file.filename}`,
      sliceCount: 1,
      fileSize: req.file.size,
      format: req.file.mimetype.includes("png") ? "PNG" : "JPG",
      scanDate: now,
      uploadedAt: now,
      analyzedAt: now,
      metadata: {
        modality: "CT",
        bodyPart: "HEAD",
        resolution: "224x224",
        originalFileName: req.file.originalname,
      },
        });
        await newScan.save({ session });

    // Create analysis result in MongoDB
    const predictionClass = data.predicted_class.toLowerCase();
        newResult = new AnalysisResult({
      scanId: newScan._id,
      prediction: predictionClass,
      confidence: data.confidence,
      probabilities: {
        Normal: data.probabilities?.Normal || 0,
        Bleeding: data.probabilities?.Bleeding || 0,
        Ischemia: data.probabilities?.Ischemia || 0,
        Other: data.probabilities?.Other || 0,
      },
      modelName: "EfficientNet-B0 + BiLSTM",
      modelVersion: "best_model.pth",
      processingTime: data.processing_time_ms,
      heatmapUrl: `/uploads/${req.file.filename}`,
      overlayUrl: `/uploads/${req.file.filename}`,
      analyzedAt: now,
        });
        await newResult.save({ session });

      });
    } finally {
      await session.endSession();
    }
    keepUploadedFile = true;

    const scanObj = newScan.toObject();
    scanObj.id = scanObj._id;

    const resultObj = newResult.toObject();
    resultObj.id = resultObj._id;

    res.json({
      success: true,
      data: {
        ...data,
        scan: scanObj,
        result: resultObj,
      },
    });
  } catch (error) {
    console.error("Prediction error:", error);
    const timedOut = error.name === "TimeoutError" || error.name === "AbortError";
    res.status(timedOut ? 504 : 503).json({
      success: false,
      error: timedOut
        ? "Prediction service timed out. Please try again."
        : "Prediction service is unavailable. Start the FastAPI service on port 8000 and try again.",
    });
  } finally {
    if (!keepUploadedFile && req.file?.path) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
});

export default router;
