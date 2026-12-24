/**
 * Return the database scan scope for staff dashboard queries.
 * Patient dashboards resolve their patient profile separately.
 * Unknown roles and authenticated users without an ID fail closed.
 */
export function buildDashboardScanFilter(user) {
  if (!user || typeof user.id !== "string" || !user.id.trim()) return null;

  if (user.role === "admin") return {};
  if (user.role === "doctor" || user.role === "radiologist") {
    return { uploadedBy: user.id };
  }

  return null;
}
