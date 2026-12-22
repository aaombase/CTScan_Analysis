import Patient from "../models/Patient.js";
import { buildPatientIdentityFilter } from "./patientIdentity.js";

const STAFF_ROLES = new Set(["doctor", "radiologist"]);

export function scanBelongsToUser(scan, user, patientId = null) {
  if (!scan || !user || !user.id) return false;

  if (user.role === "patient") {
    if (!patientId) return false;
    const scanPatientId = scan.patientId?._id ?? scan.patientId;
    return String(scanPatientId) === String(patientId);
  }

  // Admins have patient-wide access; clinicians remain limited to scans
  // they uploaded. Unknown roles must never inherit staff access.
  if (user.role === "admin") return Boolean(user.id);
  if (!STAFF_ROLES.has(user.role) || !scan.uploadedBy || !user.id) return false;

  return String(scan.uploadedBy) === String(user.id);
}

export async function canAccessScan(scan, user) {
  if (!scan || !user) return false;

  if (user.role !== "patient") {
    return scanBelongsToUser(scan, user);
  }

  const identityFilter = buildPatientIdentityFilter(user);
  const patient = identityFilter ? await Patient.findOne(identityFilter) : null;

  return scanBelongsToUser(scan, user, patient?._id);
}
