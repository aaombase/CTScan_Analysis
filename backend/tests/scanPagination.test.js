import test from "node:test";
import assert from "node:assert/strict";
import { parseScanPagination } from "../utils/scanPagination.js";

test("scan pagination uses stable defaults", () => {
  assert.deepEqual(parseScanPagination(), { page: 1, pageSize: 10, skip: 0 });
  assert.deepEqual(parseScanPagination({}), { page: 1, pageSize: 10, skip: 0 });
});

test("scan pagination computes the requested offset", () => {
  assert.deepEqual(parseScanPagination({ page: "3", pageSize: "25" }), {
    page: 3,
    pageSize: 25,
    skip: 50,
  });
});

test("scan pagination rejects malformed and non-positive values", () => {
  for (const value of ["0", "-1", "1.5", "abc", "1e2", " 2 "]) {
    assert.equal(parseScanPagination({ page: value }), null, `page=${value}`);
    assert.equal(parseScanPagination({ pageSize: value }), null, `pageSize=${value}`);
  }
});

test("scan pagination caps page and page size to safe bounds", () => {
  assert.equal(parseScanPagination({ page: "1000001" }), null);
  assert.equal(parseScanPagination({ pageSize: "101" }), null);
  assert.equal(parseScanPagination({ pageSize: "9007199254740992" }), null);
});
