import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";

// Live Montra catalogue, trimmed to what HedgeBasket needs. Weights come
// straight from Montra's public API: legs[].weightBps is each token's
// share of the basket recipe.
export async function GET() {
  try {
    const res = await fetch(
      "https://api.montramarkets.xyz/api/composites?show=all&sort=held&limit=100",
      { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000), cache: "no-store" }
    );
    if (!res.ok) throw new Error("Montra API " + res.status);
    const json = await res.json();
    const composites = (json.composites || []).map((c: any) => ({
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
    }));
    return NextResponse.json(
      { composites, totals: json.totals || null, checkedAt: new Date().toISOString() },
      { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=300" } }
    );
  } catch (e: any) {
    return NextResponse.json(
      { error: "Could not load the live catalogue. " + (e?.message || "") },
      { status: 502 }
    );
  }
}
