const REPORT_GENERATOR_ROLES = new Set(["doctor", "radiologist", "admin"]);

export function resultBelongsToScan(result, scan) {
  if (!result || !scan?._id || !result.scanId) return false;

  const resultScanId = result.scanId?._id ?? result.scanId;
  return String(resultScanId) === String(scan._id);
}

export function canGenerateReport(scan, result, user) {
  if (!scan || !result || !user || !REPORT_GENERATOR_ROLES.has(user.role)) {
    return false;
  }

  const scanOwner = scan.uploadedBy?._id ?? scan.uploadedBy;
  return Boolean(
    scanOwner &&
    user.id &&
    String(scanOwner) === String(user.id) &&
    resultBelongsToScan(result, scan)
  );
}

/**
 * Build a report-list filter from the authenticated role and resolved scope.
 * An empty scanIds array intentionally returns no clinician reports.
 */
export function buildReportListFilter(user, { patientId = null, scanIds = [] } = {}) {
  if (!user || !user.id) return null;

  if (user.role === "admin") return {};
  if (user.role === "patient") {
    return patientId ? { patientId } : null;
  }
  if (user.role === "doctor" || user.role === "radiologist") {
    if (!Array.isArray(scanIds)) return null;
    return { scanId: { $in: scanIds } };
  }

  return null;
}
