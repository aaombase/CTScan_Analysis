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
