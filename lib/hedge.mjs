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

// Perp index map built by probing perpAssetInfo across indices 0..159
// plus the HIP-3 dex bases (10000, 110000, 110001, 130000, 140000) on
// Elysium testnet, 28 Dec 2026: 165 coins answered. The public RPC rate
// limits bursts (error -32017), so probing all 165 indices on every cold
// request got most calls throttled and the hedge came back empty. The
// server now looks the index up here and re-verifies it live through
// perpAssetInfo before pricing: if the coin at that index no longer
// matches, no hedge is shown for that leg. Refresh this map by probing
// again slowly (one call at a time with a delay) when new perps list.
export const PERP_INDICES = {
  "SOL": 0, "APT": 1, "ATOM": 2, "BTC": 3, "ETH": 4, "MATIC": 5,
  "BNB": 6, "AVAX": 7, "GMT": 8, "DYDX": 9, "APE": 10, "OP": 11,
  "kPEPE": 12, "ARB": 13, "RLB": 14, "WLD": 15, "HPOS": 16, "UNIBOT": 17,
  "COMP": 18, "FXS": 19, "MKR": 20, "AAVE": 21, "SNX": 22, "RNDR": 23,
  "LDO": 24, "SUI": 25, "INJ": 26, "STX": 27, "FTM": 28, "kSHIB": 29,
  "OX": 30, "FRIEND": 31, "ZRO": 32, "BLZ": 33, "BANANA": 34, "FTT": 35,
  "TRB": 36, "CANTO": 37, "BIGTIME": 38, "NTRN": 39, "KAS": 40, "BLUR": 41,
  "TIA": 42, "BSV": 43, "TON": 44, "ADA": 45, "MINA": 46, "POLYX": 47,
  "GAS": 48, "AXL": 49, "PENDLE": 50, "STG": 51, "FET": 52, "STRAX": 53,
  "NEAR": 54, "MEME": 55, "ORDI": 56, "BADGER": 57, "NEO": 58, "ZEN": 59,
  "FIL": 60, "PYTH": 61, "RUNE": 62, "SUSHI": 63, "ILV": 64, "MAV": 65,
  "IMX": 66, "kBONK": 67, "NFTI": 68, "SUPER": 69, "USTC": 70, "JUP": 71,
  "JOE": 72, "GALA": 73, "RSR": 74, "kLUNC": 75, "JTO": 76, "ACE": 77,
  "WIF": 78, "CAKE": 79, "PEOPLE": 80, "ENS": 81, "ETC": 82, "XAI": 83,
  "MANTA": 84, "UMA": 85, "REQ": 86, "ONDO": 87, "ALT": 88, "ZETA": 89,
  "DYM": 90, "MAVIA": 91, "W": 92, "PANDORA": 93, "AI": 94, "TAO": 95,
  "PIXEL": 96, "AR": 97, "TNSR": 98, "SAGA": 99, "MERL": 100, "HBAR": 101,
  "POPCAT": 102, "OMNI": 103, "EIGEN": 104, "REZ": 105, "NOT": 106, "TURBO": 107,
  "IO": 108, "BRETT": 109, "ZK": 110, "BLAST": 111, "LISTA": 112, "MEW": 113,
  "RENDER": 114, "kDOGS": 115, "POL": 116, "CATI": 117, "CELO": 118, "HMSTR": 119,
  "SCR": 120, "NEIROETH": 121, "kNEIRO": 122, "GOAT": 123, "MOODENG": 124, "PURR": 125,
  "GRASS": 126, "PNUT": 127, "XLM": 128, "CHILLGUY": 129, "SAND": 130, "ALGO": 131,
  "ICP": 132, "IOTA": 133, "VET": 134, "HYPE": 135, "ME": 136, "MOVE": 137,
  "VIRTUAL": 138, "PENGU": 139, "USUAL": 140, "FARTCOIN": 141, "AIXBT": 142, "AI16Z": 143,
  "ZEREBRO": 144, "BIO": 145, "SPX": 146, "GRIFFAIN": 147, "S": 148, "MORPHO": 149,
  "TRUMP": 150, "ANIME": 151, "MELANIA": 152, "VINE": 153, "VVV": 154, "JELLYJELLY": 155,
  "JELLY": 156, "BERA": 157, "TST": 158, "LAYER": 159, "test:ABC": 10000, "zigg:ZIGG": 110000,
  "zigg:AAPL": 110001, "KNETIQ:kHYPE": 130000, "knetiq:KNTQ": 140000,
};

// The known perp for a ticker, or null when no probed index holds it.
// Exact coin first, then a HIP-3 dex coin such as knetiq:KNTQ.
export function knownPerp(ticker) {
  if (!ticker) return null;
  if (Object.hasOwn(PERP_INDICES, ticker)) return { coin: ticker, index: PERP_INDICES[ticker] };
  for (const [coin, index] of Object.entries(PERP_INDICES))
    if (coinMatches(coin, ticker)) return { coin, index };
  return null;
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
    if (!p)
      return { ...r, status: "unhedgeable", ticker, note: `No ${ticker || symbol} perp in the 165 probed precompile indices.` };
    if (!(p.mark > 0))
      return { ...r, status: "unpriced", ticker, coin: p.coin, index: p.index, note: `${p.coin} perp found at index ${p.index}, but markPx did not answer. Size hidden rather than guessed.` };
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
