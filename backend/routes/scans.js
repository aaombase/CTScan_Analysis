import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { v4 as uuidv4 } from "uuid";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import Scan from "../models/Scan.js";
import Patient from "../models/Patient.js";
import AnalysisResult from "../models/AnalysisResult.js";
import { canAccessScan } from "../utils/scanAccess.js";
import { UPLOADS_DIR, resolveUploadPath } from "../utils/uploadPath.js";
import { buildPatientIdentityFilter } from "../utils/patientIdentity.js";
import { buildScanListAccessFilter } from "../utils/scanListAccess.js";
import { parseScanPagination } from "../utils/scanPagination.js";
import { buildScanListFilter, parseScanSearch } from "../utils/scanListQuery.js";

const router = express.Router();

// Configure disk storage for Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + "-" + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
});

/**
 * GET /api/v1/scans
 * List scans (role-based filtering with database)
 */
router.get("/", authenticateToken, async (req, res) => {
  try {
    const { status, patientId, prediction } = req.query;
    if (
      (status !== undefined && typeof status !== "string") ||
      (patientId !== undefined && typeof patientId !== "string") ||
      (prediction !== undefined && (typeof prediction !== "string" || prediction.length > 50))
    ) {
      return res.status(400).json({ success: false, error: "Invalid scan filter parameters" });
    }

    const pagination = parseScanPagination(req.query);
    if (!pagination) {
      return res.status(400).json({ success: false, error: "Invalid pagination parameters" });
    }
    const { page, pageSize: limit, skip } = pagination;
    const userRole = req.user.role;

    // Resolve patient identity before building the immutable caller scope.
    let resolvedPatientId = null;
    if (userRole === "patient") {
      const identityFilter = buildPatientIdentityFilter(req.user);
      const patient = identityFilter ? await Patient.findOne(identityFilter) : null;

      if (!patient) {
        res.setHeader("Cache-Control", "private, no-store");
        return res.json({
          success: true,
          data: { data: [], total: 0, page, pageSize: limit, totalPages: 0 },
        });
      }
      resolvedPatientId = patient._id;
    }

    const callerScope = buildScanListAccessFilter(req.user, { patientId: resolvedPatientId });
    if (!callerScope) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }
    let matchingPatientIds;
    let matchingScanIds;

    const parsedSearch = parseScanSearch(req.query.search);
    if (!parsedSearch) {
      return res.status(400).json({ success: false, error: "Invalid search parameter" });
    }

    if (parsedSearch.regex) {
      const matchingPatients = await Patient.find({
        $or: [
          { firstName: parsedSearch.regex },
          { lastName: parsedSearch.regex },
          { patientId: parsedSearch.regex },
        ],
      }).select("_id");
      matchingPatientIds = matchingPatients.map((patient) => patient._id);
    }

    // Apply prediction filtering before count and pagination. Filtering only
    // the current page produces incomplete pages and incorrect totals.
    if (prediction) {
      const matchingResults = await AnalysisResult.find({ prediction }).select("scanId");
      matchingScanIds = matchingResults.map((result) => result.scanId);
    }

    const filter = buildScanListFilter({
      callerScope,
      status,
      patientId,
      matchingPatientIds,
      matchingScanIds,
    });
    if (!filter) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    // Pagination & query execution
    const total = await Scan.countDocuments(filter);
    const scans = await Scan.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("patientId");

    // Query analysis results for the scans on this page.
    const scanIds = scans.map((scan) => scan._id);
    const results = await AnalysisResult.find({ scanId: { $in: scanIds } });

    // Map Mongoose _id to id for frontend compatibility
    const scansWithId = scans.map(scan => {
      const scanObj = scan.toObject();
      scanObj.id = scanObj._id;
      if (scanObj.patientId && typeof scanObj.patientId === 'object') {
        scanObj.patient = scanObj.patientId;
        scanObj.patient.id = scanObj.patient._id;
      }
      
      // Attach prediction result if exists - use toString() for ObjectId comparison
      const result = results.find(r => r.scanId.toString() === scanObj._id.toString());
      if (result) {
        scanObj.result = result.toObject();
        scanObj.result.id = result._id;
      }
      return scanObj;
    });

    res.setHeader("Cache-Control", "private, no-store");
    res.json({
      success: true,
      data: {
        data: scansWithId,
        total,
        page,
        pageSize: limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get scans error:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
});

/**
 * GET /api/v1/scans/:id/images/:index
 * Stream a scan image only to a user authorized for the parent scan.
 */
router.get("/:id/images/:index", authenticateToken, async (req, res) => {
  try {
    const index = Number(req.params.index);
    if (!Number.isSafeInteger(index) || index < 0) {
      return res.status(400).json({ success: false, error: "Invalid image index" });
    }

    const scan = await Scan.findById(req.params.id);
    if (!scan) {
      return res.status(404).json({ success: false, error: "Scan not found" });
    }
    if (!(await canAccessScan(scan, req.user))) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    const imageUrl = scan.imageUrls?.[index];
    if (!imageUrl) {
      return res.status(404).json({ success: false, error: "Scan image not found" });
    }

    let imagePath;
    try {
      imagePath = resolveUploadPath(imageUrl);
    } catch {
      return res.status(404).json({ success: false, error: "Scan image not found" });
    }

    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.sendFile(imagePath, (error) => {
      if (error && !res.headersSent) {
        res.status(error.code === "ENOENT" ? 404 : 500).json({
          success: false,
          error: error.code === "ENOENT" ? "Scan image not found" : "Unable to retrieve scan image",
        });
      }
    });
  } catch (error) {
    console.error("Get scan image error:", error);
    return res.status(500).json({ success: false, error: "Internal server error" });
  }
});

/**
 * GET /api/v1/scans/:id
 * Get scan by ID
 */
router.get("/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const scan = await Scan.findById(id).populate("patientId");

    if (!scan) {
      return res.status(404).json({
        success: false,
        error: "Scan not found",
      });
    }

    if (!(await canAccessScan(scan, req.user))) {
      return res.status(403).json({
        success: false,
        error: "Access denied",
      });
    }

    const scanObj = scan.toObject();
    scanObj.id = scanObj._id;
    if (scanObj.patientId && typeof scanObj.patientId === 'object') {
      scanObj.patient = scanObj.patientId;
      scanObj.patient.id = scanObj.patient._id;
    }

    // Fetch and attach result
    const result = await AnalysisResult.findOne({ scanId: scanObj._id });
    if (result) {
      scanObj.result = result.toObject();
      scanObj.result.id = result._id;
    }

    res.json({
      success: true,
      data: scanObj,
    });
  } catch (error) {
    console.error("Get scan error:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
});

/**
 * POST /api/v1/scans/upload
 * Upload scan (doctor or patient)
 */
router.post(
  "/upload",
  authenticateToken,
  requireRole("doctor", "radiologist", "admin", "patient"),
  upload.array("files", 50),
  async (req, res) => {
    try {
      const { patientId: requestedPatientId } = req.body;
      const files = req.files || [];

      if (files.length === 0) {
        return res.status(400).json({
          success: false,
          error: "At least one file is required",
        });
      }

      // Determine patient for this upload
      let patientId = requestedPatientId;
      if (req.user.role === "patient") {
        let patient = null;
        if (req.user.patientId) {
          patient = await Patient.findById(req.user.patientId);
        } else {
          patient = await Patient.findOne({ email: req.user.email.toLowerCase().trim() });
        }

        if (!patient) {
          return res.status(400).json({
            success: false,
            error: "Patient profile not found for this account",
          });
        }
        patientId = patient._id;
      } else {
        if (!patientId) {
          return res.status(400).json({
            success: false,
            error: "Patient ID is required",
          });
        }
      }

      // Verify patient exists
      const patient = await Patient.findById(patientId);
      if (!patient) {
        return res.status(404).json({
          success: false,
          error: "Patient not found",
        });
      }

      // Create URLs for saved files
      const imageUrls = files.map(file => `/uploads/${file.filename}`);
      const thumbnailUrl = imageUrls[0] || "/placeholder.svg";

      // Create scan record in database
      const newScan = new Scan({
        patientId: patient._id,
        uploadedBy: req.user.id,
        status: "pending",
        imageUrls,
        thumbnailUrl,
        sliceCount: files.length,
        fileSize: files.reduce((acc, f) => acc + f.size, 0),
        format: path.extname(files[0].originalname).substring(1).toUpperCase() || "PNG",
        scanDate: new Date(),
        uploadedAt: new Date(),
        metadata: {
          modality: "CT",
          bodyPart: "HEAD",
          resolution: "512x512",
          sliceThickness: "5mm",
          originalFileName: files[0].originalname,
        },
      });

      await newScan.save();

      const scanObj = newScan.toObject();
      scanObj.id = scanObj._id;
      scanObj.patient = patient.toObject();
      scanObj.patient.id = scanObj.patient._id;

      res.status(201).json({
        success: true,
        data: scanObj,
      });
    } catch (error) {
      console.error("Upload scan error:", error);
      res.status(500).json({
        success: false,
        error: "Internal server error",
      });
    }
  }
);

export default router;
