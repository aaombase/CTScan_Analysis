const MAX_SCAN_SEARCH_LENGTH = 100;

function escapeRegExp(value) {
  return value.replace(/[.*+?^\x24{}()|[\\]\\]/g, "\\value.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")");
}

/**
 * Treat scan-list search input as a bounded literal, not user-supplied regex.
 * Returns null for malformed or oversized values.
 */
export function parseScanSearch(value) {
  if (value === undefined || value === null || value === "") {
    return { regex: null };
  }

  if (typeof value !== "string" || value.length > MAX_SCAN_SEARCH_LENGTH) {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) return { regex: null };

  return { regex: new RegExp(escapeRegExp(normalized), "i") };
}

/**
 * Combine caller permissions with optional request filters. Every optional
 * filter is ANDed with the immutable caller scope so query parameters can
 * narrow access but can never widen it.
 */
export function buildScanListFilter({
  callerScope,
  status,
  patientId,
  matchingPatientIds,
  matchingScanIds,
}) {
  if (!callerScope || typeof callerScope !== "object" || Array.isArray(callerScope)) {
    return null;
  }

  const filters = [callerScope];
  if (status) filters.push({ status });
  if (patientId) filters.push({ patientId });
  if (matchingPatientIds !== undefined) {
    filters.push({ patientId: { $in: matchingPatientIds } });
  }
  if (matchingScanIds !== undefined) {
    filters.push({ _id: { $in: matchingScanIds } });
  }

  return { $and: filters };
}
