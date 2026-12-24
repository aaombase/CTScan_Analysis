import test from "node:test";
import assert from "node:assert/strict";
import { buildScanListFilter, parseScanSearch } from "../utils/scanListQuery.js";

test("scan search treats regex metacharacters as literal text", () => {
  const parsed = parseScanSearch("patient.*[A]");
  assert.ok(parsed.regex);
  assert.equal(parsed.regex.test("patient.*[A]"), true);
  assert.equal(parsed.regex.test("patientXYZ"), false);
});

test("scan search accepts absent values and rejects malformed or oversized input", () => {
  assert.deepEqual(parseScanSearch(undefined), { regex: null });
  assert.deepEqual(parseScanSearch("   "), { regex: null });
  assert.equal(parseScanSearch(["alice"]), null);
  assert.equal(parseScanSearch("a".repeat(101)), null);
});

test("scan-list filters always preserve the caller scope", () => {
  assert.deepEqual(
    buildScanListFilter({
      callerScope: { uploadedBy: "doctor-a" },
      patientId: "patient-b",
    }),
    { $and: [{ uploadedBy: "doctor-a" }, { patientId: "patient-b" }] }
  );
});

test("search and prediction filters are intersected with caller scope", () => {
  assert.deepEqual(
    buildScanListFilter({
      callerScope: { uploadedBy: "doctor-a" },
      status: "completed",
      matchingPatientIds: ["patient-a"],
      matchingScanIds: ["scan-a", "scan-b"],
    }),
    {
      $and: [
        { uploadedBy: "doctor-a" },
        { status: "completed" },
        { patientId: { $in: ["patient-a"] } },
        { _id: { $in: ["scan-a", "scan-b"] } },
      ],
    }
  );
});

test("empty search or prediction matches intentionally return no records", () => {
  assert.deepEqual(
    buildScanListFilter({
      callerScope: {},
      matchingPatientIds: [],
      matchingScanIds: [],
    }),
    { $and: [{}, { patientId: { $in: [] } }, { _id: { $in: [] } }] }
  );
});

test("invalid caller scopes fail closed", () => {
  assert.equal(buildScanListFilter({ callerScope: null }), null);
  assert.equal(buildScanListFilter({ callerScope: [] }), null);
});
