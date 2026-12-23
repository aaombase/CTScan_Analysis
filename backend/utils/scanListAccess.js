/**
 * Build the maximum scan visibility scope for a scan-list request.
 * Request query parameters must be added separately so they can only narrow
 * this authenticated scope, never replace it.
 */
export function buildScanListAccessFilter(user, { patientId = null } = {}) {
  if (!user || !user.id) return null;

  if (user.role === "patient") {
    return patientId ? { patientId } : null;
  }

  if (user.role === "doctor" || user.role === "radiologist") {
    return { uploadedBy: user.id };
  }

  if (user.role === "admin") {
    return {};
  }

  return null;
}
