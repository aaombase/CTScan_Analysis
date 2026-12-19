import test from "node:test";
import assert from "node:assert/strict";
import { resultBelongsToScan } from "../utils/reportAccess.js";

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
