const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE = 1_000_000;
const MAX_PAGE_SIZE = 100;

function parseBoundedPositiveInteger(value, fallback, maximum) {
  if (value === undefined || value === null || value === "") return fallback;

  const raw = String(value);
  if (!/^[1-9]\d*$/.test(raw)) return null;

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) return null;
  return parsed;
}

/**
 * Parse scan-list pagination without allowing negative, fractional, malformed,
 * or unbounded limits to reach MongoDB.
 */
export function parseScanPagination(query = {}) {
  const page = parseBoundedPositiveInteger(query.page, DEFAULT_PAGE, MAX_PAGE);
  const pageSize = parseBoundedPositiveInteger(query.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);

  if (page === null || pageSize === null) return null;

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
  };
}
