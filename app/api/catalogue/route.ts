import { NextResponse } from "next/server";
// @ts-ignore plain mjs helpers, tested in tests/
import { mergePages, nextCursor, usableStale } from "../../../lib/catalogue.mjs";
export const dynamic = "force-dynamic";

// Live Montra catalogue, trimmed to what HedgeBasket needs. Weights come
// straight from Montra's public API: legs[].weightBps is each token's
// share of the basket recipe.
//
// Pagination: Montra pages with a `next` cursor (limit is capped
// upstream), so walk the cursor until it runs out instead of silently
// truncating at the first 100 baskets. Rollback: if Montra stops
// answering, serve the last good catalogue from memory, labelled stale,
// for up to 30 minutes rather than a blank page.

const PAGE_LIMIT = 100;
const MAX_PAGES = 10;
let lastGood: { at: number; payload: any } | null = null;

async function fetchPage(cursor: string | null) {
  const url = new URL("https://api.montramarkets.xyz/api/composites");
  url.searchParams.set("show", "all");
  url.searchParams.set("sort", "held");
  url.searchParams.set("limit", String(PAGE_LIMIT));
  if (cursor) url.searchParams.set("cursor", cursor);
  let lastErr: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Montra API " + res.status);
      return await res.json();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

const trim = (c: any) => ({
  address: c.address,
  name: c.name,
  symbol: c.symbol,
  byMontra: !!c.byMontra,
  holders: c.holders ?? null,
  heldUsd: c.heldUsd ?? null,
  valueUsd: c.value?.usd ?? null,
  imageUrl: c.imageUrl || null,
  legs: (c.legs || []).map((l: any) => ({
    address: l.address,
    symbol: l.symbol,
    kind: l.kind || null,
    weightBps: typeof l.weightBps === "number" ? l.weightBps : null,
    imageUrl: l.imageUrl || null,
  })),
});

export async function GET() {
  try {
    const pages: any[][] = [];
    const seenCursors = new Set<string>();
    let cursor: string | null = null;
    let totals: any = null;
    let partial = false;
    for (let page = 0; page < MAX_PAGES; page++) {
      let json: any;
      try {
        json = await fetchPage(cursor);
      } catch (e) {
        if (!pages.length) throw e; // nothing at all: stale fallback below
        partial = true; // later page failed: serve what we have, labelled
        break;
      }
      totals = json.totals || totals;
      pages.push((json.composites || []).map(trim));
      cursor = nextCursor(json, seenCursors, pages.length, MAX_PAGES);
      if (!cursor) break;
      seenCursors.add(cursor);
    }
    const composites = mergePages(pages);
    if (!composites.length) throw new Error("Montra catalogue came back empty");
    const payload = {
      composites,
      totals,
      pages: pages.length,
      partial,
      stale: false,
      checkedAt: new Date().toISOString(),
    };
    if (!partial) lastGood = { at: Date.now(), payload };
    return NextResponse.json(payload, {
      headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (e: any) {
    if (usableStale(lastGood)) {
      return NextResponse.json(
        { ...lastGood!.payload, stale: true, staleAgeMs: Date.now() - lastGood!.at },
        { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=120" } }
      );
    }
    return NextResponse.json(
      { error: "Could not load the live catalogue. " + (e?.message || "") },
      { status: 502 }
    );
  }
}
