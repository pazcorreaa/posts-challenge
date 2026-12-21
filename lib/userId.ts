// Result of reading a userId typed by the user or sent to the API.
// - valid with userId null: empty value, meaning "no filter" (all posts)
// - valid with a number: filter by that user
// - not valid: anything else, so no request should be made
export type ParsedUserId =
  | { valid: true; userId: number | null }
  | { valid: false };

/**
 * Validates and normalizes a userId string. Used by the page and by the API,
 * so the rule lives in one place.
 *
 * Empty (after trimming) means no filter. Otherwise only digits and a value
 * above 0 are accepted, and Number() normalizes it ("03" → 3), so equal
 * searches share one cache entry and one upstream URL.
 */
export function parseUserId(value: string | null): ParsedUserId {
  const trimmed = (value ?? "").trim();

  if (trimmed === "") {
    return { valid: true, userId: null };
  }

  if (/^\d+$/.test(trimmed) && Number(trimmed) > 0) {
    return { valid: true, userId: Number(trimmed) };
  }

  return { valid: false };
}
