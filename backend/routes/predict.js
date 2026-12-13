import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import Patient from "../models/Patient.js";
import Scan from "../models/Scan.js";
import AnalysisResult from "../models/AnalysisResult.js";
import { validatePredictionPayload } from "../utils/prediction.js";
import { UPLOADS_DIR } from "../utils/uploadPath.js";

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    if (!file.mimetype?.startsWith("image/")) {
      return callback(new Error("Only image uploads are supported"));
    }
    callback(null, true);
  },
});

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

router.post(
  "/",
  authenticateToken,
  requireRole("doctor", "radiologist", "admin", "patient"),
  upload.single("image"),
  async (req, res) => {
    let keepUploadedFile = false;
    let upstreamRequested = false;

    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "Image file is required",
        });
      }

      const user = req.user;
      let patient = null;

      // Patient accounts cannot choose another patient's record through multipart data.
      if (user.role === "patient") {
        if (user.patientId) {
          patient = await Patient.findById(user.patientId);
        } else if (user.email) {
          patient = await Patient.findOne({ email: user.email.toLowerCase().trim() });
        }
      } else if (req.body.patientId) {
        patient = await Patient.findById(req.body.patientId);
      } else {
        return res.status(400).json({
          success: false,
          error: "Please provide a patientId when uploading a scan.",
        });
      }

      if (!patient) {
        return res.status(404).json({
          success: false,
          error: user.role === "patient"
            ? "Patient profile not found for this account."
            : "Patient not found.",
        });
      }

      const fileBuffer = await fs.promises.readFile(req.file.path);
      const formData = new FormData();
      formData.append(
        "image",
        new Blob([fileBuffer], { type: req.file.mimetype }),
        req.file.filename
      );

      upstreamRequested = true;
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

      await newScan.save();

      const newResult = new AnalysisResult({
        scanId: newScan._id,
        prediction: data.predicted_class.toLowerCase(),
        confidence: data.confidence,
        probabilities: {
          Normal: data.probabilities.Normal ?? 0,
          Bleeding: data.probabilities.Bleeding ?? 0,
          Ischemia: data.probabilities.Ischemia ?? 0,
          Other: data.probabilities.Other ?? 0,
        },
        modelName: "EfficientNet-B0 + BiLSTM",
        modelVersion: "best_model.pth",
        processingTime: data.processing_time_ms,
        heatmapUrl: `/uploads/${req.file.filename}`,
        overlayUrl: `/uploads/${req.file.filename}`,
        analyzedAt: now,
      });

      try {
        await newResult.save();
      } catch (error) {
        // Avoid leaving a completed scan without its corresponding analysis result.
        await Scan.deleteOne({ _id: newScan._id }).catch(() => {});
        throw error;
      }

      keepUploadedFile = true;
      const scanObj = newScan.toObject();
      scanObj.id = scanObj._id;
      const resultObj = newResult.toObject();
      resultObj.id = resultObj._id;

      return res.status(201).json({
        success: true,
        data: { ...data, scan: scanObj, result: resultObj },
      });
    } catch (error) {
      console.error("Prediction error:", error);
      const timedOut = error.name === "TimeoutError" || error.name === "AbortError";
      const upstreamUnavailable = upstreamRequested && error.name === "TypeError";
      const status = timedOut ? 504 : upstreamUnavailable ? 503 : 500;
      return res.status(status).json({
        success: false,
        error: timedOut
          ? "Prediction service timed out. Please try again."
          : upstreamUnavailable
            ? "Prediction service is unavailable. Start the FastAPI service and try again."
            : "Unable to save or process the prediction.",
      });
    } finally {
      if (!keepUploadedFile && req.file?.path) {
        await fs.promises.unlink(req.file.path).catch(() => {});
      }
    }
  }
);

export default router;
