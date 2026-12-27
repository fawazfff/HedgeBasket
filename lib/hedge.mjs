// HedgeBasket core: map Composite legs to HyperCore perp coins, decode
// EL1Read precompile responses, and size the short hedge per leg.
// Pure functions, no network. The server route does the live eth_calls.

// Elysium testnet (chain 99801) EL1Read precompiles, HyperEVM addresses.
// Called with raw ABI arguments and NO function selector.
export const PRECOMPILES = {
  markPx: "0x0000000000000000000000000000000000000806",
  oraclePx: "0x0000000000000000000000000000000000000807",
  l1BlockNumber: "0x0000000000000000000000000000000000000809",
  perpAssetInfo: "0x000000000000000000000000000000000000080a",
  bbo: "0x000000000000000000000000000000000000080e",
};
export const TESTNET_RPC = "https://testnet-rpc.elysium.kinetiq.xyz";
export const TESTNET_CHAIN_ID = 99801;

// Which perp ticker a leg would hedge with, or null when no hedge makes
// sense. Tokenized stocks arrive as EQNVDA or wNVDAx, wrapped majors as
// WHYPE. The mapping is only a candidate: the server still has to find
// that coin live through perpAssetInfo before any hedge is shown.
export function candidateTicker(symbol) {
  const s = String(symbol || "").trim();
  if (!s) return null;
  if (/^(USDC|USDT|DAI)$/i.test(s)) return null; // dollar leg, nothing to hedge
  const known = { WHYPE: "HYPE", WBTC: "BTC", WETH: "ETH", WSOL: "SOL" };
  if (known[s.toUpperCase()]) return known[s.toUpperCase()];
  let t = s;
  if (/^EQ[A-Z]+$/.test(t)) t = t.slice(2);
  else if (/^w[A-Za-z]+x$/.test(t)) t = t.slice(1, -1);
  return t.toUpperCase();
}

export function isDollarLeg(symbol) {
  return /^(USDC|USDT|DAI)$/i.test(String(symbol || "").trim());
}

// A probed coin matches a ticker exactly, or as a HIP-3 dex coin such as
// knetiq:KNTQ or zigg:AAPL.
export function coinMatches(coin, ticker) {
  if (!coin || !ticker) return false;
  return coin === ticker || coin.endsWith(":" + ticker);
}

function words(hex) {
  const raw = String(hex || "").replace(/^0x/, "");
  const out = [];
  for (let i = 0; i + 64 <= raw.length; i += 64) out.push(BigInt("0x" + raw.slice(i, i + 64)));
  return { raw, out };
}

export function decodeUint(hex) {
  const { out } = words(hex);
  return out.length ? out[0] : null;
}

// perpAssetInfo returns a tuple: offset, then (coin offset, marginTableId,
// szDecimals, maxLeverage, onlyIsolated), then the coin string.
// Verified live against Elysium testnet on 27 Dec 2026.
export function decodePerpAssetInfo(hex) {
  const { raw, out } = words(hex);
  if (out.length < 7) return null;
  const coinLen = Number(out[6]);
  if (!coinLen || coinLen > 64) return null;
  const coinHex = raw.slice(7 * 64, 7 * 64 + coinLen * 2);
  let coin = "";
  for (let i = 0; i + 2 <= coinHex.length; i += 2)
    coin += String.fromCharCode(parseInt(coinHex.slice(i, i + 2), 16));
  if (!coin) return null;
  return {
    coin,
    marginTableId: Number(out[2]),
    szDecimals: Number(out[3]),
    maxLeverage: Number(out[4]),
    onlyIsolated: out[5] !== 0n,
  };
}

export function decodeBbo(hex) {
  const { out } = words(hex);
  if (out.length < 2) return null;
  return { bidRaw: out[0], askRaw: out[1] };
}

// Precompile prices are scaled by 10^(6 - szDecimals).
export function priceFromRaw(raw, szDecimals) {
  if (raw == null) return null;
  return Number(raw) / 10 ** (6 - szDecimals);
}

// rows: exposure() output [{leg, pct, dollars}]
// prices: Map ticker -> {index, coin, szDecimals, mark, oracle, bid, ask}
// A leg with no live perp found stays plainly unhedgeable. Nothing is
// estimated from another market.
export function hedgePlan(rows, prices) {
  const plan = rows.map((r) => {
    const symbol = r.leg.symbol;
    if (isDollarLeg(symbol))
      return { ...r, status: "dollar", note: "Dollar leg. No hedge needed." };
    const ticker = candidateTicker(symbol);
    const p = ticker ? prices.get(ticker) : null;
    if (!p || !(p.mark > 0))
      return { ...r, status: "unhedgeable", ticker, note: `No ${ticker || symbol} perp found in the probed precompile indices.` };
    return {
      ...r,
      status: "hedgeable",
      ticker,
      coin: p.coin,
      index: p.index,
      szDecimals: p.szDecimals,
      maxLeverage: p.maxLeverage,
      mark: p.mark,
      oracle: p.oracle,
      bid: p.bid,
      ask: p.ask,
      shortUnits: r.dollars / p.mark,
      shortNotional: r.dollars,
    };
  });
  const total = plan.reduce((s, r) => s + r.dollars, 0);
  const hedged = plan.filter((r) => r.status === "hedgeable").reduce((s, r) => s + r.dollars, 0);
  const dollar = plan.filter((r) => r.status === "dollar").reduce((s, r) => s + r.dollars, 0);
  return {
    rows: plan,
    total,
    hedgedDollars: hedged,
    dollarDollars: dollar,
    residualDollars: total - hedged - dollar,
    hedgedPct: total > 0 ? (hedged / total) * 100 : 0,
    coveredPct: total > 0 ? ((hedged + dollar) / total) * 100 : 0,
  };
}
