import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { UPLOADS_DIR, resolveUploadPath } from "../uploadPath.js";

test("resolves a stored upload filename inside the uploads directory", () => {
  assert.equal(resolveUploadPath("/uploads/scan-123.png"), path.join(UPLOADS_DIR, "scan-123.png"));
});

test("rejects paths outside the uploads URL namespace", () => {
  assert.throws(() => resolveUploadPath("/etc/passwd"), TypeError);
  assert.throws(() => resolveUploadPath("scan-123.png"), TypeError);
});

test("rejects traversal and nested paths", () => {
  assert.throws(() => resolveUploadPath("/uploads/../.env"), TypeError);
  assert.throws(() => resolveUploadPath("/uploads/nested/scan.png"), TypeError);
  assert.throws(() => resolveUploadPath("/uploads/.."), TypeError);
});

test("rejects empty and non-string upload references", () => {
  assert.throws(() => resolveUploadPath("/uploads/"), TypeError);
  assert.throws(() => resolveUploadPath(null), TypeError);
});