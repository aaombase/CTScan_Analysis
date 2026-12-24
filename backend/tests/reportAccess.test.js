import test from "node:test";
import assert from "node:assert/strict";
import { buildReportListFilter, canGenerateReport, resultBelongsToScan } from "../utils/reportAccess.js";

test("accepts an analysis result linked to the requested scan", () => {
  assert.equal(resultBelongsToScan({ scanId: "scan-1" }, { _id: "scan-1" }), true);
});

test("accepts populated scan references", () => {
  assert.equal(resultBelongsToScan({ scanId: { _id: "scan-1" } }, { _id: "scan-1" }), true);
});

test("rejects a result belonging to another scan", () => {
  assert.equal(resultBelongsToScan({ scanId: "scan-2" }, { _id: "scan-1" }), false);
});

test("fails closed for missing result, scan, or relationship", () => {
  assert.equal(resultBelongsToScan(null, { _id: "scan-1" }), false);
  assert.equal(resultBelongsToScan({ scanId: "scan-1" }, null), false);
  assert.equal(resultBelongsToScan({}, { _id: "scan-1" }), false);
});

test("only the owning clinician can generate a report for a linked result", () => {
  const scan = { _id: "scan-1", uploadedBy: "doctor-1" };
  const result = { scanId: "scan-1" };

  assert.equal(canGenerateReport(scan, result, { id: "doctor-1", role: "doctor" }), true);
  assert.equal(canGenerateReport(scan, result, { id: "doctor-2", role: "doctor" }), false);
  assert.equal(canGenerateReport(scan, result, { id: "patient-1", role: "patient" }), false);
});

test("report generation rejects mismatched or incomplete scan ownership data", () => {
  assert.equal(
    canGenerateReport(
      { _id: "scan-1", uploadedBy: "doctor-1" },
      { scanId: "scan-2" },
      { id: "doctor-1", role: "doctor" }
    ),
    false
  );
  assert.equal(canGenerateReport({ _id: "scan-1" }, { scanId: "scan-1" }, { id: "doctor-1", role: "doctor" }), false);
  assert.equal(canGenerateReport(null, { scanId: "scan-1" }, { id: "doctor-1", role: "doctor" }), false);
});

test("report list filters patients to their own patient record", () => {
  assert.deepEqual(
    buildReportListFilter({ id: "user-1", role: "patient" }, { patientId: "patient-1" }),
    { patientId: "patient-1" }
  );
  assert.equal(buildReportListFilter({ id: "user-1", role: "patient" }), null);
});

test("report list gives admins global scope and clinicians uploader-scoped reports", () => {
  assert.deepEqual(buildReportListFilter({ id: "admin-1", role: "admin" }), {});
  assert.deepEqual(
    buildReportListFilter({ id: "doctor-1", role: "doctor" }, { scanIds: ["scan-1", "scan-2"] }),
    { scanId: { $in: ["scan-1", "scan-2"] } }
  );
  assert.deepEqual(
    buildReportListFilter({ id: "rad-1", role: "radiologist" }, { scanIds: [] }),
    { scanId: { $in: [] } }
  );
});

test("report list rejects missing identities and unknown roles", () => {
  assert.equal(buildReportListFilter({ role: "admin" }), null);
  assert.equal(buildReportListFilter({ id: "user-1", role: "support" }), null);
});
