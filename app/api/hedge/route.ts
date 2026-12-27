import { NextResponse } from "next/server";
// @ts-ignore plain mjs helpers, tested in tests/
import { PRECOMPILES, TESTNET_RPC, candidateTicker, coinMatches, decodePerpAssetInfo, decodeUint, decodeBbo, priceFromRaw } from "../../../lib/hedge.mjs";
export const dynamic = "force-dynamic";

// Live EL1Read precompile reads on Elysium testnet (chain 99801).
// Composites come from Montra mainnet; perp prices come from the testnet
// alpha precompiles until they land on mainnet. Every number here is an
// eth_call made by this route. If the precompiles do not answer, the
// route says so plainly and the page shows no hedge sizes.

const PROBE_MAX = 160; // perp indices 0..159, HYPE sits at 135
const DEX_BASES = [10000, 110000, 110001, 130000, 140000]; // HIP-3 dex coins
let cache: { at: number; coins: Map<string, any>; probed: number } | null = null;

async function ethCall(to: string, data: string, tries = 3): Promise<string | null> {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(TESTNET_RPC, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 HedgeBasket" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      const json = await res.json();
      if (typeof json.result === "string" && json.result !== "0x") return json.result;
      if (json.error) return null; // revert, e.g. EL1ReadUnavailable for empty indices
    } catch { /* transport hiccup, retry */ }
    await new Promise((r) => setTimeout(r, 350 * (i + 1)));
  }
  return null;
}

const u32 = (n: number) => "0x" + n.toString(16).padStart(64, "0");

async function probeCoins() {
  if (cache && Date.now() - cache.at < 15 * 60 * 1000) return cache;
  const indices = [...Array(PROBE_MAX).keys(), ...DEX_BASES];
  const coins = new Map<string, any>();
  let cursor = 0;
  async function worker() {
    while (cursor < indices.length) {
      const index = indices[cursor++];
      const hex = await ethCall(PRECOMPILES.perpAssetInfo, u32(index), 2);
      const info = hex ? decodePerpAssetInfo(hex) : null;
      if (info) coins.set(info.coin, { index, ...info });
    }
  }
  await Promise.all(Array.from({ length: 12 }, worker));
  cache = { at: Date.now(), coins, probed: indices.length };
  return cache;
}

export async function GET(req: Request) {
  const symbols = (new URL(req.url).searchParams.get("symbols") || "")
    .split(",").map((s) => s.trim()).filter(Boolean).slice(0, 16);
  const tickers = [...new Set(symbols.map(candidateTicker).filter(Boolean))] as string[];
  try {
    const [{ coins, probed }, blockHex] = await Promise.all([
      probeCoins(),
      ethCall(PRECOMPILES.l1BlockNumber, "0x"),
    ]);
    const l1Block = blockHex ? Number(decodeUint(blockHex)) : null;
    if (!coins.size || l1Block == null) throw new Error("precompiles did not answer");
    const prices: Record<string, any> = {};
    await Promise.all(tickers.map(async (ticker) => {
      const found = [...coins.values()].find((c) => coinMatches(c.coin, ticker));
      if (!found) return;
      const [markHex, oracleHex, bboHex] = await Promise.all([
        ethCall(PRECOMPILES.markPx, u32(found.index)),
        ethCall(PRECOMPILES.oraclePx, u32(found.index)),
        ethCall(PRECOMPILES.bbo, u32(found.index)),
      ]);
      const bbo = bboHex ? decodeBbo(bboHex) : null;
      prices[ticker] = {
        index: found.index, coin: found.coin, szDecimals: found.szDecimals,
        maxLeverage: found.maxLeverage,
        mark: priceFromRaw(markHex ? decodeUint(markHex) : null, found.szDecimals),
        oracle: priceFromRaw(oracleHex ? decodeUint(oracleHex) : null, found.szDecimals),
        bid: bbo && bbo.bidRaw > 0n ? priceFromRaw(bbo.bidRaw, found.szDecimals) : null,
        ask: bbo && bbo.askRaw > 0n ? priceFromRaw(bbo.askRaw, found.szDecimals) : null,
      };
    }));
    return NextResponse.json({
      source: "Elysium testnet alpha, EL1Read precompiles",
      chainId: 99801,
      l1Block,
      probedIndices: probed,
      mappedCoins: coins.size,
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
