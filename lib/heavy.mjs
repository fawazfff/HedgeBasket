// HedgeBasket core maths. Pure functions, no network, fully unit tested.
//
// A Montra Composite lists its legs with weightBps (basis points of the
// basket). HedgeBasket asks one question of those weights: how much of this
// basket is really just one token?

export function weightedLegs(composite) {
  return (composite?.legs || [])
    .filter((l) => typeof l.weightBps === "number" && l.weightBps > 0)
    .slice()
    .sort((a, b) => b.weightBps - a.weightBps);
}

// Stamp thresholds on the top leg's share of the basket.
export function stampFor(topPct) {
  if (topPct >= 70) return { key: "one-token", label: "One token runs it", tone: "orange" };
  if (topPct >= 50) return { key: "heavy", label: "Heavy leg", tone: "orange" };
  if (topPct >= 35) return { key: "top-heavy", label: "Top-heavy", tone: "lime" };
  return { key: "balanced", label: "Balanced", tone: "green" };
}

export function analyse(composite) {
  const legs = weightedLegs(composite);
  const totalBps = legs.reduce((s, l) => s + l.weightBps, 0);
  if (!legs.length || totalBps <= 0) return null;
  const shares = legs.map((l) => l.weightBps / totalBps);
  const top = legs[0];
  const topPct = shares[0] * 100;
  // Effective number of bets: 1 / sum(w^2). An even 4 token basket scores
  // 4. A basket that is 84% one token scores close to 1, however many
  // tokens are printed on the label.
  const effectiveBets = 1 / shares.reduce((s, w) => s + w * w, 0);
  return {
    legs,
    shares,
    totalBps,
    top,
    topPct,
    restPct: 100 - topPct,
    effectiveBets,
    stamp: stampFor(topPct),
    unweighted: (composite.legs || []).length - legs.length,
  };
}

// Split a dollar amount across the legs by weight. A negative or
// non-numeric amount is treated as zero, never as negative dollars.
export function exposure(composite, amount = 100) {
  const a = analyse(composite);
  if (!a) return [];
  const amt = Number.isFinite(amount) && amount > 0 ? amount : 0;
  return a.legs.map((leg, i) => ({
    leg,
    pct: a.shares[i] * 100,
    dollars: a.shares[i] * amt,
  }));
}

// Leaderboard of the most concentrated baskets. One and two token baskets
// are left out by default: a single token basket is 100% itself, which
// tells you nothing. The interesting lie is a basket that looks spread
// out and is not.
export function leaderboard(composites, { minLegs = 3, limit = 10 } = {}) {
  return (composites || [])
    .map((c) => ({ composite: c, a: analyse(c) }))
    .filter((r) => r.a && r.a.legs.length >= minLegs)
    .sort((x, y) => y.a.topPct - x.a.topPct)
    .slice(0, limit);
}

export function mostBalanced(composites, { minLegs = 3, limit = 4 } = {}) {
  return (composites || [])
    .map((c) => ({ composite: c, a: analyse(c) }))
    .filter((r) => r.a && r.a.legs.length >= minLegs)
    .sort((x, y) => x.a.topPct - y.a.topPct)
    .slice(0, limit);
}

// Search by basket name, basket symbol, basket address, or a token inside
// it. Address fragments work too, so a pasted contract address finds its
// basket even when the name is a copy of another one.
export function search(composites, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  const scored = [];
  for (const c of composites || []) {
    const name = (c.name || "").toLowerCase();
    const symbol = (c.symbol || "").toLowerCase();
    const address = (c.address || "").toLowerCase();
    let score = -1;
    if (name === q || symbol === q || address === q) score = 0;
    else if (name.startsWith(q) || symbol.startsWith(q)) score = 1;
    else if (name.includes(q) || symbol.includes(q) || address.includes(q)) score = 2;
    else if ((c.legs || []).some((l) => (l.symbol || "").toLowerCase() === q)) score = 3;
    else if ((c.legs || []).some(
      (l) => (l.symbol || "").toLowerCase().includes(q) || (l.address || "").toLowerCase().includes(q)
    )) score = 4;
    if (score >= 0) scored.push({ c, score });
  }
  return scored.sort((x, y) => x.score - y.score).map((r) => r.c);
}

export function catalogueStats(composites) {
  const rows = (composites || [])
    .map((c) => ({ c, a: analyse(c) }))
    .filter((r) => r.a);
  const baskets = rows.filter((r) => r.a.legs.length >= 3);
  return {
    total: (composites || []).length,
    baskets: baskets.length,
    overHalf: baskets.filter((r) => r.a.topPct >= 50).length,
    oneToken: baskets.filter((r) => r.a.topPct >= 70).length,
    balanced: baskets.filter((r) => r.a.topPct < 35).length,
  };
}

export function verdictLine(composite, a) {
  if (!a) return "";
  const cents = Math.round(a.topPct);
  if (a.topPct >= 70)
    return `${cents} cents of every dollar here is ${a.top.symbol}. The other ${a.legs.length - 1} tokens share the last ${Math.round(a.restPct)} cents.`;
  if (a.topPct >= 50)
    return `More than half of every dollar is ${a.top.symbol}. Whatever ${a.top.symbol} does, this basket mostly does.`;
  if (a.topPct >= 35)
    return `${a.top.symbol} leads with ${cents} cents of every dollar. Noticeable, not the whole story.`;
  return `No token runs this one. The biggest leg, ${a.top.symbol}, is only ${cents} cents of every dollar.`;
}
