import test from "node:test";
import assert from "node:assert/strict";

process.env.JWT_SECRET = "a".repeat(64);
const { getJwtConfig } = await import("../config/jwt.js");

test("rejects a missing JWT secret", () => {
  assert.throws(() => getJwtConfig({}), /JWT_SECRET must be configured/);
});

test("rejects the documented insecure placeholder", () => {
  assert.throws(
    () => getJwtConfig({ JWT_SECRET: "your-secret-key-change-in-production" }),
    /JWT_SECRET must be configured/
  );
});

test("rejects secrets shorter than 32 characters", () => {
  assert.throws(
    () => getJwtConfig({ JWT_SECRET: "too-short" }),
    /JWT_SECRET must be configured/
  );
});

test("accepts a sufficiently long secret and applies the default expiry", () => {
  const config = getJwtConfig({ JWT_SECRET: "b".repeat(64) });
  assert.equal(config.secret, "b".repeat(64));
  assert.equal(config.expiresIn, "24h");
});

test("honors an explicitly configured token expiry", () => {
  const config = getJwtConfig({
    JWT_SECRET: "c".repeat(64),
    JWT_EXPIRES_IN: "2h",
  });
  assert.equal(config.expiresIn, "2h");
});
