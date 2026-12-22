import express from "express";
import { authenticateToken } from "../middleware/auth.js";
import Patient from "../models/Patient.js";
import Scan from "../models/Scan.js";
import AnalysisResult from "../models/AnalysisResult.js";
import Report from "../models/Report.js";
import { buildDashboardScanFilter } from "../utils/dashboardAccess.js";
import { buildPatientIdentityFilter } from "../utils/patientIdentity.js";

const router = express.Router();

/**
 * GET /api/v1/dashboard/stats
 * Get dashboard statistics (role-based)
 */
router.get("/stats", authenticateToken, async (req, res) => {
  try {
    res.setHeader("Cache-Control", "private, no-store");
    const userRole = req.user.role;

    if (userRole === "patient") {
      const identityFilter = buildPatientIdentityFilter(req.user);
      const patient = identityFilter ? await Patient.findOne(identityFilter) : null;
      if (!patient) {
        return res.status(404).json({ success: false, error: "Patient profile not found" });
      }

      const patientId = patient._id;
      
      const totalReports = await Report.countDocuments({ patientId });
      const completedReports = await Report.countDocuments({ patientId, status: "finalized" });
      const pendingReports = await Report.countDocuments({ patientId, status: "draft" });

      const recentReports = await Report.find({ patientId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate("scanId")
        .populate("resultId")
        .populate("patientId");

      const mappedReports = recentReports.map((report) => {
        const reportObj = report.toObject();
        reportObj.id = reportObj._id;
        if (reportObj.scanId && typeof reportObj.scanId === 'object') {
          reportObj.scan = reportObj.scanId;
          reportObj.scan.id = reportObj.scan._id;
        }
        if (reportObj.resultId && typeof reportObj.resultId === 'object') {
          reportObj.result = reportObj.resultId;
          reportObj.result.id = reportObj.result._id;
        }
        if (reportObj.patientId && typeof reportObj.patientId === 'object') {
          reportObj.patient = reportObj.patientId;
          reportObj.patient.id = reportObj.patient._id;
        }
        return reportObj;
      });

      const stats = {
        totalReports,
        completedReports,
        pendingReports,
        recentReports: mappedReports,
      };

      return res.json({
        success: true,
        data: stats,
      });
    }

    const scanFilter = buildDashboardScanFilter(req.user);
    if (!scanFilter) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    const totalScansCount = await Scan.countDocuments(scanFilter);
    const accessibleScans = await Scan.find(scanFilter, "_id");
    const accessibleScanIds = accessibleScans.map((scan) => scan._id);

    const analyzedScansCount = await AnalysisResult.countDocuments({ scanId: { $in: accessibleScanIds } });
    const positiveStrokeCasesCount = await AnalysisResult.countDocuments({ 
      scanId: { $in: accessibleScanIds }, 
      prediction: { $in: ["Bleeding", "Ischemia", "bleeding", "ischemia", "stroke"] } 
    });
    const pendingScansCount = await Scan.countDocuments({ 
      ...scanFilter, 
      status: { $in: ["pending", "analyzing"] } 
    });

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const todayScansCount = await Scan.countDocuments({
      ...scanFilter,
      createdAt: { $gte: startOfToday }
    });

    const recentScans = await Scan.find(scanFilter)
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("patientId");

    const mappedScans = recentScans.map((scan) => {
      const scanObj = scan.toObject();
      scanObj.id = scanObj._id;
      if (scanObj.patientId && typeof scanObj.patientId === 'object') {
        scanObj.patient = scanObj.patientId;
        scanObj.patient.id = scanObj.patient._id;
      }
      return scanObj;
    });

    // Calculate weekly trend (last 7 days)
    const weeklyTrend = [];
    for (let i = 6; i >= 0; i--) {
      const dateStart = new Date();
      dateStart.setHours(0, 0, 0, 0);
      dateStart.setDate(dateStart.getDate() - i);
      
      const dateEnd = new Date(dateStart);
      dateEnd.setHours(23, 59, 59, 999);
      
      const count = await Scan.countDocuments({
        ...scanFilter,
        createdAt: { $gte: dateStart, $lte: dateEnd }
      });
      weeklyTrend.push(count);
    }

    const stats = {
      totalScans: totalScansCount,
      analyzedScans: analyzedScansCount,
      positiveStrokeCases: positiveStrokeCasesCount,
      pendingScans: pendingScansCount,
      todayScans: todayScansCount,
      weeklyTrend: weeklyTrend,
      recentScans: mappedScans,
    };

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error("Get dashboard stats error:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
});

export default router;
