import test from "node:test";
import assert from "node:assert/strict";
import { canGenerateReport, resultBelongsToScan } from "../utils/reportAccess.js";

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
