import test from "node:test";
import assert from "node:assert/strict";
import { buildPatientIdentityFilter } from "../utils/patientIdentity.js";

test("prefers a stable patient ID from the authenticated identity", () => {
  assert.deepEqual(
    buildPatientIdentityFilter({ patientId: " pat_123 ", email: "other@example.com" }),
    { _id: "pat_123" }
  );
});

test("normalizes legacy email identity before lookup", () => {
  assert.deepEqual(
    buildPatientIdentityFilter({ email: "  PATIENT@EXAMPLE.COM " }),
    { email: "patient@example.com" }
  );
});

test("does not build a lookup from missing or malformed identity claims", () => {
  assert.equal(buildPatientIdentityFilter(null), null);
  assert.equal(buildPatientIdentityFilter({}), null);
  assert.equal(buildPatientIdentityFilter({ email: "   " }), null);
  assert.equal(buildPatientIdentityFilter({ email: 42 }), null);
});
