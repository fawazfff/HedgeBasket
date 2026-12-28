import { test } from "node:test";
import assert from "node:assert/strict";
import { mergePages, nextCursor, usableStale } from "../lib/catalogue.mjs";

test("mergePages dedupes by address across cursor pages, keeps order", () => {
  const merged = mergePages([
    [{ address: "0xAAA", name: "Bedrock" }, { address: "0xBBB", name: "Elon" }],
    [{ address: "0xbbb", name: "Elon shifted" }, { address: "0xCCC", name: "Compute" }],
    [{ name: "no address" }, null],
  ]);
  assert.deepEqual(merged.map((c) => c.name), ["Bedrock", "Elon", "Compute"]);
  assert.deepEqual(mergePages([]), []);
  assert.deepEqual(mergePages(null), []);
});

test("nextCursor stops at end, on a repeated cursor, and at the cap", () => {
  assert.equal(nextCursor({ next: "abc" }, new Set(), 1), "abc");
  assert.equal(nextCursor({}, new Set(), 1), null);
  assert.equal(nextCursor({ next: "" }, new Set(), 1), null);
  assert.equal(nextCursor({ next: "abc" }, new Set(["abc"]), 2), null);
  assert.equal(nextCursor({ next: "abc" }, new Set(), 10, 10), null);
});

test("usableStale only inside the rollback window", () => {
  const now = 1_000_000_000;
  assert.equal(usableStale({ at: now - 60_000 }, now), true);
  assert.equal(usableStale({ at: now - 31 * 60_000 }, now), false);
  assert.equal(usableStale(null, now), false);
  assert.equal(usableStale({}, now), false);
});
