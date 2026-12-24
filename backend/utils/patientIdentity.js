/**
 * Resolve a patient's profile using only identity claims from the verified JWT.
 * Prefer the stable patientId claim; use normalized email only for legacy tokens.
 */
export function buildPatientIdentityFilter(user) {
  if (!user) return null;

  if (typeof user.patientId === "string" && user.patientId.trim()) {
    return { _id: user.patientId.trim() };
  }

  const email = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
  return email ? { email } : null;
}
