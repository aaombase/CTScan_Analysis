import dotenv from "dotenv";

// Load the backend environment before route modules capture JWT configuration.
// This module is imported by authentication routes and middleware.
dotenv.config();

const PLACEHOLDER_VALUES = new Set([
  "your-secret-key-change-in-production",
  "changeme",
  "change-me",
  "secret",
]);

export function getJwtConfig(env = process.env) {
  const secret = env.JWT_SECRET?.trim();

  if (!secret || PLACEHOLDER_VALUES.has(secret.toLowerCase()) || secret.length < 32) {
    throw new Error(
      "JWT_SECRET must be configured with a unique random value of at least 32 characters."
    );
  }

  return {
    secret,
    expiresIn: env.JWT_EXPIRES_IN || "24h",
  };
}

// Fail during backend startup rather than silently signing tokens with a public key.
export const JWT_CONFIG = getJwtConfig();
