import test from "node:test";
import assert from "node:assert/strict";
import { scanBelongsToUser } from "../utils/scanAccess.js";

test("patients can access only scans linked to their patient record", () => {
  const user = { id: "user-1", role: "patient" };
  assert.equal(scanBelongsToUser({ patientId: "patient-1" }, user, "patient-1"), true);
  assert.equal(scanBelongsToUser({ patientId: "patient-2" }, user, "patient-1"), false);
});

test("patients without a resolved patient profile cannot access scans", () => {
  assert.equal(
    scanBelongsToUser({ patientId: "patient-1" }, { id: "user-1", role: "patient" }),
    false
  );
});

test("staff can access scans they uploaded", () => {
  const user = { id: "doctor-1", role: "doctor" };
  assert.equal(scanBelongsToUser({ uploadedBy: "doctor-1" }, user), true);
  assert.equal(scanBelongsToUser({ uploadedBy: "doctor-2" }, user), false);
});

test("missing scan or user identity is always denied", () => {
  assert.equal(scanBelongsToUser(null, { id: "doctor-1", role: "doctor" }), false);
  assert.equal(scanBelongsToUser({ uploadedBy: "doctor-1" }, null), false);
  assert.equal(scanBelongsToUser({ patientId: "patient-1" }, { role: "patient" }, "patient-1"), false);
  assert.equal(scanBelongsToUser({ uploadedBy: "doctor-1" }, { role: "admin" }), false);
});

test("staff access fails closed when ownership identifiers are missing", () => {
  assert.equal(scanBelongsToUser({ uploadedBy: "doctor-1" }, { role: "doctor" }), false);
  assert.equal(scanBelongsToUser({ role: "doctor", id: "doctor-1" }, { role: "doctor", id: "doctor-1" }), false);
});

test("admins can access patient-wide scans without being the uploader", () => {
  assert.equal(scanBelongsToUser({ uploadedBy: "doctor-1" }, { id: "admin-1", role: "admin" }), true);
});

test("admin access still requires an authenticated identity", () => {
  assert.equal(scanBelongsToUser({ uploadedBy: "doctor-1" }, { role: "admin" }), false);
});

test("unknown roles cannot inherit clinician scan access", () => {
  assert.equal(scanBelongsToUser({ uploadedBy: "user-1" }, { id: "user-1", role: "support" }), false);
});
