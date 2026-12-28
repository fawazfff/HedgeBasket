import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyse, exposure, leaderboard, mostBalanced, search,
  catalogueStats, stampFor, verdictLine,
} from "../lib/heavy.mjs";

// Real weights read from the live Montra catalogue on 27 Dec 2026.
const montq = { name: "Montq", symbol: "Montq", address: "0xc445bd967aa6a9223a72039fb4de8b45bd35b091", legs: [
  { symbol: "USDC", weightBps: 8407 }, { symbol: "MONTRA", weightBps: 800 }, { symbol: "KNTQ", weightBps: 793 } ] };
const friend = { name: "4 Friend", symbol: "4", address: "0x5049c1e596bb630662ce3934ef6482caba7dfee9", legs: [
  { symbol: "UNSEEN", weightBps: 7021 }, { symbol: "LiquidV", weightBps: 1195 },
  { symbol: "EACCAT", weightBps: 1118 }, { symbol: "YTR", weightBps: 666 } ] };
const bedrock = { name: "Bedrock", symbol: "BEDROCK", address: "0x78688be7f30a2c57614ea3ac62ad48bcc8c69806", legs: [
  { symbol: "WHYPE", weightBps: 5584 }, { symbol: "KNTQ", weightBps: 2821 }, { symbol: "MONTRA", weightBps: 1595 } ] };
const inu = { name: "Artificial Inu", symbol: "AI", address: "0x4203311624bf4787d2a3057236dfb20ec91e5094", legs: [
  { symbol: "EQANT", weightBps: 1428 }, { symbol: "EQMETA", weightBps: 1366 },
  { symbol: "EQSPCX", weightBps: 1354 }, { symbol: "wNVDAx", weightBps: 1223 },
  { symbol: "EQGOOG", weightBps: 1192 }, { symbol: "wQQQx", weightBps: 1191 },
  { symbol: "EQAAPL", weightBps: 1145 }, { symbol: "EQTSLA", weightBps: 1101 } ] };
const single = { name: "Solo", symbol: "SOLO", address: "0xaaa", legs: [{ symbol: "WHYPE", weightBps: 10000 }] };
const unweighted = { name: "2154", symbol: "2154", address: "0xbbb", legs: [
  { symbol: "MONTRA", weightBps: null }, { symbol: "ICE", weightBps: null } ] };

test("Montq is 84% USDC with about 1.4 effective bets", () => {
  const a = analyse(montq);
  assert.equal(a.top.symbol, "USDC");
  assert.ok(Math.abs(a.topPct - 84.07) < 0.1);
  assert.ok(Math.abs(a.effectiveBets - 1.39) < 0.02);
  assert.equal(a.stamp.key, "one-token");
});

test("4 Friend is 70% UNSEEN, Bedrock 56% WHYPE", () => {
  assert.ok(Math.abs(analyse(friend).topPct - 70.21) < 0.1);
  assert.equal(analyse(friend).top.symbol, "UNSEEN");
  assert.ok(Math.abs(analyse(bedrock).topPct - 55.84) < 0.1);
  assert.equal(analyse(bedrock).stamp.key, "heavy");
  assert.ok(Math.abs(analyse(bedrock).effectiveBets - 2.4) < 0.02);
});

test("Artificial Inu is genuinely balanced", () => {
  const a = analyse(inu);
  assert.ok(a.topPct < 15);
  assert.ok(a.effectiveBets > 7.8);
  assert.equal(a.stamp.key, "balanced");
});

test("an even basket scores its full leg count", () => {
  const even = { legs: [2500, 2500, 2500, 2500].map((w, i) => ({ symbol: "T" + i, weightBps: w })) };
  assert.ok(Math.abs(analyse(even).effectiveBets - 4) < 1e-9);
});

test("$100 exposure splits by weight and adds back up", () => {
  const rows = exposure(montq, 100);
  assert.ok(Math.abs(rows[0].dollars - 84.07) < 0.1);
  assert.ok(Math.abs(rows.reduce((s, r) => s + r.dollars, 0) - 100) < 1e-9);
});

test("leaderboard ranks by concentration and skips one token baskets", () => {
  const board = leaderboard([bedrock, single, montq, friend, inu]);
  assert.deepEqual(board.map((r) => r.composite.name), ["Montq", "4 Friend", "Bedrock", "Artificial Inu"]);
  assert.equal(mostBalanced([montq, inu, bedrock])[0].composite.name, "Artificial Inu");
});

test("search matches name, symbol, address fragment and leg symbol", () => {
  const all = [montq, friend, bedrock, inu];
  assert.equal(search(all, "bedrock")[0].name, "Bedrock");
  assert.equal(search(all, "BEDROCK")[0].name, "Bedrock");
  assert.equal(search(all, "0xc445bd")[0].name, "Montq");
  assert.equal(search(all, "unseen")[0].name, "4 Friend");
  assert.equal(search(all, "nope").length, 0);
  assert.equal(search(all, "").length, 0);
});

test("unweighted baskets analyse to null instead of crashing", () => {
  assert.equal(analyse(unweighted), null);
  assert.deepEqual(exposure(unweighted), []);
});

test("stats and stamps", () => {
  const s = catalogueStats([montq, friend, bedrock, inu, single]);
  assert.equal(s.total, 5);
  assert.equal(s.baskets, 4);
  assert.equal(s.overHalf, 3);
  assert.equal(s.oneToken, 2);
  assert.equal(s.balanced, 1);
  assert.equal(stampFor(84).label, "One token runs it");
  assert.equal(stampFor(14).label, "Balanced");
  assert.match(verdictLine(montq, analyse(montq)), /84 cents of every dollar here is USDC/);
});

test("search matches partial leg symbols and ranks exact first", () => {
  const all = [montq, friend, bedrock, inu];
  assert.equal(search(all, "uns")[0].name, "4 Friend");
  assert.equal(search(all, "whyp")[0].name, "Bedrock");
  assert.equal(search(all, "bed")[0].name, "Bedrock");
});

test("exposure clamps negative and non-numeric amounts to zero", () => {
  assert.ok(exposure(bedrock, -50).every((r) => r.dollars === 0));
  assert.ok(exposure(bedrock, NaN).every((r) => r.dollars === 0));
});
