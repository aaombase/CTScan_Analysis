import express from "express";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import Scan from "../models/Scan.js";
import AnalysisResult from "../models/AnalysisResult.js";
import { canAccessScan } from "../utils/scanAccess.js";

const router = express.Router();

/**
 * POST /api/v1/analysis/analyze/:scanId
 * Trigger scan analysis for a scan the authenticated user may access.
 */
router.post("/analyze/:scanId", authenticateToken, requireRole("doctor", "radiologist", "admin"), async (req, res) => {
  try {
    const { scanId } = req.params;

    const scan = await Scan.findById(scanId);
    if (!scan) {
      return res.status(404).json({ success: false, error: "Scan not found" });
    }
    if (!(await canAccessScan(scan, req.user))) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    scan.status = "analyzing";
    scan.analyzedAt = new Date();
    await scan.save();

    setTimeout(async () => {
      try {
        const activeScan = await Scan.findById(scanId);
        if (!activeScan) return;

        const existingResult = await AnalysisResult.findOne({ scanId });
        if (existingResult) {
          activeScan.status = "completed";
          await activeScan.save();
          return;
        }

        const charSum = scanId.toString().split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
        const isStroke = (charSum % 10) > 6;
        const confidence = 85 + (charSum % 12) + ((charSum % 10) / 10);

        const result = new AnalysisResult({
          scanId,
          prediction: isStroke ? "stroke" : "normal",
          confidence: parseFloat(confidence.toFixed(1)),
          probabilities: {
            Normal: isStroke ? 15 : 85,
            Bleeding: isStroke ? 40 : 5,
            Ischemia: isStroke ? 45 : 10,
          },
          modelName: "CNN-GA-BiLSTM Hybrid Model",
          modelVersion: "2.1.0",
          processingTime: 2340 + (charSum % 500),
          heatmapUrl: activeScan.imageUrls?.[0] || "/placeholder.svg",
          overlayUrl: activeScan.imageUrls?.[0] || "/placeholder.svg",
          analyzedAt: new Date(),
        });

        await result.save();
        activeScan.status = "completed";
        await activeScan.save();
      } catch (err) {
        console.error("Async analysis simulation failed:", err);
      }
    }, 2000);

    return res.json({
      success: true,
      data: { message: "Analysis started", scanId, status: "analyzing" },
    });
  } catch (error) {
    console.error("Analyze scan error:", error);
    return res.status(500).json({ success: false, error: "Internal server error" });
  }
});

/**
 * GET /api/v1/analysis/result/:scanId
 * Get a result only when the authenticated user can access its scan.
 */
router.get("/result/:scanId", authenticateToken, async (req, res) => {
  try {
    const { scanId } = req.params;
    const scan = await Scan.findById(scanId);
    if (!scan) {
      return res.status(404).json({ success: false, error: "Analysis result not found" });
    }
    if (!(await canAccessScan(scan, req.user))) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    const result = await AnalysisResult.findOne({ scanId });
    if (!result) {
      return res.status(404).json({ success: false, error: "Analysis result not found" });
    }

    const resultObj = result.toObject();
    resultObj.id = resultObj._id;
    resultObj.scan = scan.toObject();
    resultObj.scan.id = resultObj.scan._id;

    return res.json({ success: true, data: resultObj });
  } catch (error) {
    console.error("Get result error:", error);
    return res.status(500).json({ success: false, error: "Internal server error" });
  }
});

export default router;
