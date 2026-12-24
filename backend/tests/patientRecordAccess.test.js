import test from "node:test";
import assert from "node:assert/strict";
import { buildPatientScanFilter, canViewPatientRecord } from "../utils/patientRecordAccess.js";

test("patients can view only their own patient record", () => {
  assert.equal(canViewPatientRecord({ role: "patient", patientId: "patient-1" }, "patient-1"), true);
  assert.equal(canViewPatientRecord({ role: "patient", patientId: "patient-1" }, "patient-2"), false);
  assert.equal(canViewPatientRecord({ role: "patient" }, "patient-1"), false);
});

test("staff roles can view patient records", () => {
  for (const role of ["doctor", "radiologist", "admin"]) {
    assert.equal(canViewPatientRecord({ role, id: "staff-1" }, "patient-1"), true);
  }
});

test("doctors and radiologists are scoped to scans they uploaded", () => {
  assert.deepEqual(buildPatientScanFilter({ role: "doctor", id: "doctor-1" }, "patient-1"), {
    patientId: "patient-1", uploadedBy: "doctor-1",
  });
  assert.deepEqual(buildPatientScanFilter({ role: "radiologist", id: "rad-1" }, "patient-1"), {
    patientId: "patient-1", uploadedBy: "rad-1",
  });
});

test("patients and admins receive the appropriate patient-wide scan scope", () => {
  assert.deepEqual(buildPatientScanFilter({ role: "patient", id: "user-1" }, "patient-1"), { patientId: "patient-1" });
  assert.deepEqual(buildPatientScanFilter({ role: "admin", id: "admin-1" }, "patient-1"), { patientId: "patient-1" });
});

test("unknown roles and missing identities fail closed", () => {
  assert.equal(canViewPatientRecord({ role: "guest", id: "user-1" }, "patient-1"), false);
  assert.equal(canViewPatientRecord({ role: "admin" }, "patient-1"), false);
  assert.equal(canViewPatientRecord({ role: "doctor" }, "patient-1"), false);
  assert.equal(buildPatientScanFilter({ role: "doctor" }, "patient-1"), null);
  assert.equal(buildPatientScanFilter({ role: "admin" }, "patient-1"), null);
  assert.equal(buildPatientScanFilter({ role: "admin", id: "admin-1" }, null), null);
  assert.equal(buildPatientScanFilter(null, "patient-1"), null);
});
