import test from "node:test";
import assert from "node:assert/strict";
import { buildScanListAccessFilter } from "../utils/scanListAccess.js";

test("patients are scoped to their resolved patient record", () => {
  assert.deepEqual(
    buildScanListAccessFilter({ id: "user-a", role: "patient" }, { patientId: "patient-a" }),
    { patientId: "patient-a" }
  );
  assert.equal(buildScanListAccessFilter({ id: "user-a", role: "patient" }), null);
});

test("doctors and radiologists are scoped to scans they uploaded", () => {
  assert.deepEqual(
    buildScanListAccessFilter({ id: "doctor-a", role: "doctor" }),
    { uploadedBy: "doctor-a" }
  );
  assert.deepEqual(
    buildScanListAccessFilter({ id: "radiologist-a", role: "radiologist" }),
    { uploadedBy: "radiologist-a" }
  );
});

test("admins receive a patient-wide scan list scope", () => {
  assert.deepEqual(buildScanListAccessFilter({ id: "admin-a", role: "admin" }), {});
});

test("unknown roles and missing identities fail closed", () => {
  assert.equal(buildScanListAccessFilter({ id: "user-a", role: "support" }), null);
  assert.equal(buildScanListAccessFilter({ role: "admin" }), null);
  assert.equal(buildScanListAccessFilter(null), null);
});
