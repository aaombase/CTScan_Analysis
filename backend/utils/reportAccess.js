export function resultBelongsToScan(result, scan) {
  if (!result || !scan?._id || !result.scanId) return false;

  const resultScanId = result.scanId?._id ?? result.scanId;
  return String(resultScanId) === String(scan._id);
}
