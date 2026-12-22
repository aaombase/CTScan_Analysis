const STAFF_ROLES = new Set(["doctor", "radiologist", "admin"]);

export function canViewPatientRecord(user, patientId) {
  if (!user || !user.id || !patientId) return false;
  if (STAFF_ROLES.has(user.role)) return true;
  return user.role === "patient" && Boolean(user.patientId) && String(user.patientId) === String(patientId);
}

export function buildPatientScanFilter(user, patientId) {
  if (!user || !user.id || !patientId) return null;
  if (user.role === "patient" || user.role === "admin") {
    return { patientId };
  }
  if ((user.role === "doctor" || user.role === "radiologist") && user.id) {
    return { patientId, uploadedBy: user.id };
  }
  return null;
}
