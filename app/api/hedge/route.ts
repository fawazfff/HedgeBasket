import { NextResponse } from "next/server";
// @ts-ignore plain mjs helpers, tested in tests/
import { PRECOMPILES, TESTNET_RPC, PERP_INDICES, candidateTicker, coinMatches, knownPerp, decodePerpAssetInfo, decodeUint, decodeBbo, priceFromRaw } from "../../../lib/hedge.mjs";
export const dynamic = "force-dynamic";

// Live EL1Read precompile reads on Elysium testnet (chain 99801).
// Composites come from Montra mainnet; perp prices come from the testnet
// alpha precompiles until they land on mainnet. Every number here is an
// eth_call made by this route. If the precompiles do not answer, the
// route says so plainly and the page shows no hedge sizes.
//
// The public RPC rate limits bursts (JSON-RPC error -32017). Probing all
// 165 perp indices on a cold request got most calls throttled from
// Vercel's shared egress, and caching that partial map left the live
// hedge empty. So the index map in lib/hedge.mjs (built by probing
// perpAssetInfo across 0..159 plus the HIP-3 dex bases) is looked up
// locally, each requested leg's index is re-verified live through
// perpAssetInfo, and only then are markPx, oraclePx and bbo read.
// Rate-limit answers are retried with backoff, verified coins and
// prices are cached briefly in memory, and concurrent requests for the
// same ticker share one in-flight read instead of stampeding the RPC.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Bounded retries: 3 tries x 5s keeps a whole multi-leg request well
// inside the serverless time limit instead of dying as a gateway 502.
async function ethCall(to: string, data: string, tries = 3): Promise<string | null> {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(TESTNET_RPC, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 HedgeBasket" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      if (res.status === 429 || res.status >= 500) throw new Error("rpc http " + res.status);
      const json = await res.json();
      if (typeof json.result === "string" && json.result !== "0x") return json.result;
      if (json.error) {
        const rateLimited = json.error.code === -32017 || /rate limit/i.test(json.error.message || "");
        if (!rateLimited) return null; // revert, e.g. EL1ReadUnavailable
        throw new Error("rpc rate limited");
      }
      return null;
    } catch {
      if (i === tries - 1) return null;
      await sleep(400 * 2 ** i + Math.random() * 200);
    }
  }
  return null;
}

const u32 = (n: number) => "0x" + n.toString(16).padStart(64, "0");

// Verified perpAssetInfo per index, and priced tickers, cached briefly.
// Only successes are cached, so a throttled read never poisons later ones.
const verified = new Map<number, { at: number; info: any }>();
const priced = new Map<string, { at: number; price: any }>();
const inFlight = new Map<string, Promise<any>>();

async function priceTicker(ticker: string) {
  const hit = priced.get(ticker);
  if (hit && Date.now() - hit.at < 45_000) return hit.price;
  // Rollback: a price read successfully in the last 30 minutes beats a
  // blank plan when the RPC throttles. It is labelled stale so the page
  // never passes it off as a fresh read.
  const staleFallback = () =>
    hit && Date.now() - hit.at < 30 * 60_000
      ? { ...hit.price, stale: true, staleAgeMs: Date.now() - hit.at }
      : null;
  if (inFlight.has(ticker)) return inFlight.get(ticker);
  const work = (async () => {
    const known = knownPerp(ticker);
    if (!known) return null; // no perp in the probed indices
    let info = verified.get(known.index)?.info;
    if (!info || Date.now() - (verified.get(known.index)?.at || 0) > 15 * 60_000) {
      const hex = await ethCall(PRECOMPILES.perpAssetInfo, u32(known.index));
      info = hex ? decodePerpAssetInfo(hex) : null;
      if (!info) return staleFallback() || { index: known.index, coin: known.coin, mark: null, oracle: null, bid: null, ask: null, unverified: true };
      verified.set(known.index, { at: Date.now(), info });
    }
    if (!coinMatches(info.coin, ticker)) return null; // index moved; show no hedge
    const [markHex, oracleHex, bboHex] = await Promise.all([
      ethCall(PRECOMPILES.markPx, u32(known.index)),
      ethCall(PRECOMPILES.oraclePx, u32(known.index)),
      ethCall(PRECOMPILES.bbo, u32(known.index)),
    ]);
    const bbo = bboHex ? decodeBbo(bboHex) : null;
    const price = {
      index: known.index, coin: info.coin, szDecimals: info.szDecimals,
      maxLeverage: info.maxLeverage,
      mark: priceFromRaw(markHex ? decodeUint(markHex) : null, info.szDecimals),
      oracle: priceFromRaw(oracleHex ? decodeUint(oracleHex) : null, info.szDecimals),
      bid: bbo && bbo.bidRaw > 0n ? priceFromRaw(bbo.bidRaw, info.szDecimals) : null,
      ask: bbo && bbo.askRaw > 0n ? priceFromRaw(bbo.askRaw, info.szDecimals) : null,
    };
    if (price.mark != null && price.mark > 0) {
      priced.set(ticker, { at: Date.now(), price });
      return price;
    }
    return staleFallback() || price;
  })();
  inFlight.set(ticker, work);
  try { return await work; } finally { inFlight.delete(ticker); }
}

export async function GET(req: Request) {
  const symbols = (new URL(req.url).searchParams.get("symbols") || "")
    .split(",").map((s) => s.trim()).filter(Boolean).slice(0, 16);
  const tickers = [...new Set(symbols.map(candidateTicker).filter(Boolean))] as string[];
  try {
    const blockHex = await ethCall(PRECOMPILES.l1BlockNumber, "0x");
    const l1Block = blockHex ? Number(decodeUint(blockHex)) : null;
    const prices: Record<string, any> = {};
    // Sequential per ticker keeps the burst small enough for the RPC.
    for (const ticker of tickers) {
      const price = await priceTicker(ticker);
      if (price) prices[ticker] = price;
    }
    const knownTickers = tickers.filter((t) => knownPerp(t));
    const pricedKnown = knownTickers.filter((t) => prices[t]?.mark > 0);
    if (knownTickers.length && !pricedKnown.length)
      throw new Error("precompiles did not answer for " + knownTickers.join(", "));
    if (l1Block == null && !Object.keys(prices).length && tickers.length)
      throw new Error("precompiles did not answer");
    return NextResponse.json({
      source: "Elysium testnet alpha, EL1Read precompiles",
      chainId: 99801,
      l1Block,
      probedIndices: Object.keys(PERP_INDICES).length,
      mappedCoins: Object.keys(PERP_INDICES).length,
      verifiedTickers: Object.keys(prices),
      stale: Object.values(prices).some((p: any) => p?.stale),
      prices,
      checkedAt: new Date().toISOString(),
    }, { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch (e: any) {
    return NextResponse.json({
      error: "EL1Read precompiles unavailable right now. Hedge sizes are hidden rather than guessed. " + (e?.message || ""),
      source: "Elysium testnet alpha, EL1Read precompiles",
      chainId: 99801,
    }, { status: 502 });
  }
}
