import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  candidateTicker, coinMatches, decodePerpAssetInfo, decodeUint,
  decodeBbo, priceFromRaw, hedgePlan, PRECOMPILES,
} from "../lib/hedge.mjs";

test("leg symbols map to perp tickers", () => {
  assert.equal(candidateTicker("WHYPE"), "HYPE");
  assert.equal(candidateTicker("KNTQ"), "KNTQ");
  assert.equal(candidateTicker("wNVDAx"), "NVDA");
  assert.equal(candidateTicker("EQNVDA"), "NVDA");
  assert.equal(candidateTicker("EQAAPL"), "AAPL");
  assert.equal(candidateTicker("wSPYx"), "SPY");
  assert.equal(candidateTicker("USDC"), null);
});

test("HIP-3 dex coins match their ticker", () => {
  assert.ok(coinMatches("knetiq:KNTQ", "KNTQ"));
  assert.ok(coinMatches("zigg:AAPL", "AAPL"));
  assert.ok(coinMatches("HYPE", "HYPE"));
  assert.ok(!coinMatches("HYPER", "HYPE"));
});

// Real response shape captured from Elysium testnet perpAssetInfo(135):
// tuple offset 32, coin offset 160, marginTableId, szDecimals 2,
// maxLeverage 10, onlyIsolated 0, coin length 4, "HYPE".
function perpInfoHex(coin, margin, sz, lev, iso) {
  const w = (n) => n.toString(16).padStart(64, "0");
  const coinHex = [...coin].map((c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("").padEnd(64, "0");
  return "0x" + w(32) + w(160) + w(margin) + w(sz) + w(lev) + w(iso) + w(coin.length) + coinHex;
}

test("perpAssetInfo decodes the live testnet shape", () => {
  const info = decodePerpAssetInfo(perpInfoHex("HYPE", 10, 2, 10, 0));
  assert.deepEqual(info, { coin: "HYPE", marginTableId: 10, szDecimals: 2, maxLeverage: 10, onlyIsolated: false });
  const aapl = decodePerpAssetInfo(perpInfoHex("zigg:AAPL", 2, 2, 50, 0));
  assert.equal(aapl.coin, "zigg:AAPL");
  assert.equal(decodePerpAssetInfo("0x"), null);
});

test("prices decode with 10^(6-szDecimals)", () => {
  // Live testnet reads, 27 Dec 2026: HYPE mark raw 692670 sz 2, BTC 494470 sz 5.
  assert.equal(priceFromRaw(692670n, 2), 69.267);
  assert.equal(priceFromRaw(494470n, 5), 49447);
  assert.equal(decodeUint("0x" + (830723682).toString(16).padStart(64, "0")), 830723682n);
  const bbo = decodeBbo("0x" + (692670).toString(16).padStart(64, "0") + "0".repeat(64));
  assert.equal(bbo.bidRaw, 692670n);
  assert.equal(bbo.askRaw, 0n);
});

test("hedge plan sizes shorts and leaves the rest plain", () => {
  // Bedrock at $100: WHYPE 55.84, KNTQ 28.21, MONTRA 15.95.
  const rows = [
    { leg: { symbol: "WHYPE" }, pct: 55.84, dollars: 55.84 },
    { leg: { symbol: "KNTQ" }, pct: 28.21, dollars: 28.21 },
    { leg: { symbol: "MONTRA" }, pct: 15.95, dollars: 15.95 },
  ];
  const prices = new Map([
    ["HYPE", { index: 135, coin: "HYPE", szDecimals: 2, maxLeverage: 10, mark: 69.267, oracle: 110.5, bid: 69.267, ask: null }],
    ["KNTQ", { index: 140000, coin: "knetiq:KNTQ", szDecimals: 4, maxLeverage: 50, mark: 1, oracle: 1, bid: null, ask: null }],
  ]);
  const plan = hedgePlan(rows, prices);
  assert.equal(plan.rows[0].status, "hedgeable");
  assert.ok(Math.abs(plan.rows[0].shortUnits - 55.84 / 69.267) < 1e-9);
  assert.equal(plan.rows[1].shortUnits, 28.21);
  assert.equal(plan.rows[2].status, "unhedgeable");
  assert.ok(Math.abs(plan.hedgedPct - 84.05) < 0.01);
  assert.ok(Math.abs(plan.residualDollars - 15.95) < 1e-9);
});

test("dollar legs need no hedge", () => {
  const plan = hedgePlan([{ leg: { symbol: "USDC" }, pct: 84.07, dollars: 84.07 }], new Map());
  assert.equal(plan.rows[0].status, "dollar");
  assert.equal(plan.coveredPct, 100);
});

test("Solidity adapter uses raw staticcalls to the precompiles", () => {
  const sol = readFileSync(new URL("../contracts/EL1Read.sol", import.meta.url), "utf8");
  for (const addr of Object.values(PRECOMPILES)) assert.ok(sol.includes(addr), addr);
  assert.ok(sol.includes("staticcall(abi.encode(perpIndex))"), "raw ABI, no selector");
  assert.ok(sol.includes('staticcall("")'), "l1BlockNumber takes no arguments");
});

test("known perp index map covers catalogue hedgeable legs", async () => {
  const { knownPerp, PERP_INDICES } = await import("../lib/hedge.mjs");
  assert.equal(Object.keys(PERP_INDICES).length, 165);
  assert.deepEqual(knownPerp("HYPE"), { coin: "HYPE", index: 135 });
  assert.deepEqual(knownPerp("KNTQ"), { coin: "knetiq:KNTQ", index: 140000 });
  assert.deepEqual(knownPerp("AAPL"), { coin: "zigg:AAPL", index: 110001 });
  assert.equal(knownPerp("MONTRA"), null);
  assert.equal(knownPerp("UNSEEN"), null);
});

test("verified perp with no mark is unpriced, not unhedgeable", () => {
  const rows = [{ leg: { symbol: "WHYPE" }, pct: 100, dollars: 100 }];
  const prices = new Map([["HYPE", { index: 135, coin: "HYPE", mark: null }]]);
  const plan = hedgePlan(rows, prices);
  assert.equal(plan.rows[0].status, "unpriced");
  assert.match(plan.rows[0].note, /markPx did not answer/);
  assert.equal(plan.coveredPct, 0);
});
