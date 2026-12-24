import test from "node:test";
import assert from "node:assert/strict";
import { buildDashboardScanFilter } from "../utils/dashboardAccess.js";

test("doctors and radiologists only receive their own uploaded scans", () => {
  assert.deepEqual(
    buildDashboardScanFilter({ id: "doctor-1", role: "doctor" }),
    { uploadedBy: "doctor-1" }
  );
  assert.deepEqual(
    buildDashboardScanFilter({ id: "radiologist-1", role: "radiologist" }),
    { uploadedBy: "radiologist-1" }
  );
});

test("admins receive the patient-wide dashboard scope", () => {
  assert.deepEqual(buildDashboardScanFilter({ id: "admin-1", role: "admin" }), {});
});

test("patients must use the patient-profile dashboard path", () => {
  assert.equal(buildDashboardScanFilter({ id: "patient-user-1", role: "patient" }), null);
});

test("unknown roles and missing identities fail closed", () => {
  assert.equal(buildDashboardScanFilter({ id: "user-1", role: "support" }), null);
  assert.equal(buildDashboardScanFilter({ role: "admin" }), null);
  assert.equal(buildDashboardScanFilter(null), null);
});
