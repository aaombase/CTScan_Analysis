import Patient from "../models/Patient.js";

export function scanBelongsToUser(scan, user, patientId = null) {
  if (!scan || !user) return false;

  if (user.role === "patient") {
    if (!patientId) return false;
    const scanPatientId = scan.patientId?._id ?? scan.patientId;
    return String(scanPatientId) === String(patientId);
  }

  if (!scan.uploadedBy || !user.id) return false;
  return String(scan.uploadedBy) === String(user.id);
}

export async function canAccessScan(scan, user) {
  if (!scan || !user) return false;

  if (user.role !== "patient") {
    return scanBelongsToUser(scan, user);
  }

  let patient = null;
  if (user.patientId) {
    patient = await Patient.findById(user.patientId);
  } else if (user.email) {
    patient = await Patient.findOne({ email: user.email.toLowerCase().trim() });
  }

  return scanBelongsToUser(scan, user, patient?._id);
}
