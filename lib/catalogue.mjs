// Pure helpers for the Montra catalogue route: cursor pagination and
// last-good (stale) fallback. No network here; the route does the fetches.

// Merge paginated catalogue pages, deduping by address (a basket can
// shift between pages while we walk the cursor). First sighting wins,
// which keeps the sort=held order from the earliest page.
export function mergePages(pages) {
  const seen = new Set();
  const out = [];
  for (const page of pages || []) {
    for (const c of page || []) {
      const key = String(c?.address || "").toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
  }
  return out;
}

// Next cursor to request, or null when pagination is done: no cursor,
// a repeated cursor (upstream loop), or the page cap is reached.
export function nextCursor(json, seenCursors, pageCount, maxPages = 10) {
  const next = typeof json?.next === "string" && json.next ? json.next : null;
  if (!next) return null;
  if (pageCount >= maxPages) return null;
  if (seenCursors && seenCursors.has(next)) return null;
  return next;
}

// A cached payload is usable as a rollback/stale fallback while it is
// younger than maxAgeMs. Older than that, failing plainly is honester
// than serving ancient numbers.
export function usableStale(entry, now = Date.now(), maxAgeMs = 30 * 60_000) {
  return !!entry && typeof entry.at === "number" && now - entry.at < maxAgeMs;
}
