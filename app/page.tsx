"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
// @ts-ignore plain mjs helpers, tested in tests/
import { analyse, exposure, leaderboard, mostBalanced, search, catalogueStats, verdictLine } from "../lib/heavy.mjs";
// @ts-ignore plain mjs helpers, tested in tests/
import { hedgePlan } from "../lib/hedge.mjs";

type Leg = { address: string; symbol: string; kind: string | null; weightBps: number | null; imageUrl: string | null };
type Comp = { address: string; name: string; symbol: string; byMontra: boolean; holders: number | null; heldUsd: number | null; valueUsd: number | null; imageUrl: string | null; legs: Leg[] };

const money = (n: number | null) => {
  if (n == null || !Number.isFinite(n)) return "not priced";
  const abs = Math.abs(n);
  if (abs !== 0 && abs < 0.01) return "$" + n.toLocaleString(undefined, { maximumSignificantDigits: 3 });
  const digits = abs < 100 ? 2 : 0;
  return "$" + n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: digits });
};
const pct = (n: number) => n.toFixed(1) + "%";
const short = (a: string) => a.slice(0, 6) + "..." + a.slice(-4);
const initials = (n: string) => n.replace(/[^A-Za-z0-9 ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
const SEG = ["#0057ff", "#ff6a1a", "#18c964", "#c6f542", "#6a5cff", "#ffb020", "#00b8a9", "#ff4d8d"];
const proxied = (u: string | null) => (u ? "/api/img?u=" + encodeURIComponent(u) : null);

function TokenIcon({ src, label, size = 42, round = 12 }: { src: string | null; label: string; size?: number; round?: number }) {
  const [bad, setBad] = useState(false);
  const url = proxied(src);
  if (url && !bad)
    return <img className="tokenicon" src={url} alt={label + " logo"} width={size} height={size} loading="lazy" decoding="async" style={{ borderRadius: round }} onError={() => setBad(true)} />;
  return <span className="tokenicon fallback" style={{ width: size, height: size, borderRadius: round, fontSize: Math.max(11, size * 0.34) }} aria-label={label}>{label.replace(/^(w|EQ)/, "").slice(0, 2).toUpperCase()}</span>;
}

function Stamp({ a }: { a: any }) {
  return <span className={"hlstamp " + a.stamp.tone}>{a.stamp.label}</span>;
}

export default function Home() {
  const [list, setList] = useState<Comp[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [pickAddr, setPickAddr] = useState("");
  const [amountText, setAmountText] = useState("100");
  const amount = Math.max(0, Number(amountText) || 0);
  const [copied, setCopied] = useState("");
  const [hedgeState, setHedgeState] = useState<{ key: string; data: any; error: string }>({ key: "", data: null, error: "" });
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Client timeouts: a hung request must end in a plain error and a
    // retry, not an endless "Loading". Catalogue gets one retry.
    const loadCatalogue = async (attempt = 0): Promise<any> => {
      try {
        const r = await fetch("/api/catalogue", { signal: AbortSignal.timeout(15000) });
        return await r.json();
      } catch (e) {
        if (attempt >= 1) throw e;
        await new Promise((res) => setTimeout(res, 1000));
        return loadCatalogue(attempt + 1);
      }
    };
    loadCatalogue().then((d) => {
      if (d.error) { setErr(d.error); return; }
      const comps: Comp[] = d.composites || [];
      setList(comps);
      const wanted = (new URLSearchParams(location.search).get("c") || "").toLowerCase();
      const start = comps.find((c) => c.address.toLowerCase() === wanted)
        || comps.find((c) => c.name === "Bedrock")
        || comps.find((c) => analyse(c)) || comps[0];
      if (start) setPickAddr(start.address);
    }).catch(() => setErr("Could not load the live catalogue. Check your connection and refresh."))
      .finally(() => setLoading(false));
  }, []);

  const pick = useMemo(() => list.find((c) => c.address === pickAddr) || null, [list, pickAddr]);
  const symbolsKey = pick ? pick.legs.map((l) => l.symbol).join(",") : "";
  useEffect(() => {
    if (!symbolsKey) return;
    const ctrl = new AbortController();
    const timeout = AbortSignal.timeout(25000);
    fetch("/api/hedge?symbols=" + encodeURIComponent(symbolsKey), { signal: AbortSignal.any([ctrl.signal, timeout]) })
      .then((r) => r.json())
      .then((d) => setHedgeState({ key: symbolsKey, data: d.error ? null : d, error: d.error || "" }))
      .catch(() => {
        if (ctrl.signal.aborted) return; // user picked another basket
        setHedgeState({ key: symbolsKey, data: null, error: timeout.aborted
          ? "The precompile read timed out after 25 seconds. Hedge sizes are hidden rather than guessed. Pick the basket again to retry."
          : "EL1Read precompiles unavailable right now. Hedge sizes are hidden rather than guessed." });
      });
    return () => ctrl.abort();
  }, [symbolsKey]);
  const hedge = hedgeState.key === symbolsKey ? hedgeState.data : null;
  const hedgeErr = hedgeState.key === symbolsKey ? hedgeState.error : "";
  const hedgeLoading = !!symbolsKey && hedgeState.key !== symbolsKey;
  const a = useMemo(() => (pick ? analyse(pick) : null), [pick]);
  const rows = useMemo(() => (pick ? exposure(pick, amount) : []), [pick, amount]);
  const plan = useMemo(() => (hedge?.prices ? hedgePlan(rows, new Map(Object.entries(hedge.prices))) : null), [rows, hedge]);
  const results: Comp[] = useMemo(() => search(list, q).slice(0, 8), [list, q]);
  const board = useMemo(() => leaderboard(list, { minLegs: 3, limit: 10 }), [list]);
  const balanced = useMemo(() => mostBalanced(list, { minLegs: 3, limit: 4 }), [list]);
  const stats = useMemo(() => catalogueStats(list), [list]);

  function choose(c: Comp, scroll = true) {
    setPickAddr(c.address);
    setQ("");
    const url = new URL(location.href);
    url.searchParams.set("c", c.address);
    history.replaceState(null, "", url);
    if (scroll) setTimeout(() => boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }
  function clearSearch() { setQ(""); }
  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setCopied(what); }
    catch { setCopied("copy failed"); }
    setTimeout(() => setCopied(""), 2200);
  }
  const example = (name: string) => {
    const matches = list.filter((c) => c.name === name && analyse(c));
    if (!matches.length) return undefined;
    // For the balanced example pick the most balanced namesake, else the heaviest.
    return name === "Artificial Inu"
      ? matches.sort((x, y) => (analyse(x)?.topPct ?? 0) - (analyse(y)?.topPct ?? 0))[0]
      : matches.sort((x, y) => (analyse(y)?.topPct ?? 0) - (analyse(x)?.topPct ?? 0))[0];
  };
  const examples = ["Bedrock", "Montq", "4 Friend", "Artificial Inu"].map(example).filter(Boolean) as Comp[];

  return (
    <main>
      <header className="top"><nav className="pillnav">
        <Link className="brand" href="/"><img className="logoimg" src="/logo.svg" alt="HedgeBasket logo" width={36} height={36} />HedgeBasket</Link>
        <span className="navlinks"><a href="#leaderboard">Heaviest baskets</a><Link href="/how-it-works">How it works</Link></span>
        <a className="cta" href="#board">Hedge a basket</a>
      </nav></header>

      <section className="hero">
        <div className="hang" aria-hidden="true">
          <span className="tile t1">84%</span><span className="tile t2">70%</span>
          <span className="tile t3">56%</span><span className="tile t4">14%</span>
          <span className="tile t6">1.4</span><span className="tile t7">7.9</span>
        </div>
        <p className="badge"><b>EL1Read live</b><i /> Precompile prices, Elysium testnet alpha</p>
        <h1>Your basket<br /><span>has a hedge.</span></h1>
        <p className="lede">One token secretly runs most baskets, so one short can hedge most of the risk. HedgeBasket weighs every Montra Composite, then sizes the exact HyperCore short for each leg from live EL1Read precompile prices.</p>

        <form className="search" onSubmit={(e) => { e.preventDefault(); if (results[0]) choose(results[0]); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a basket, symbol, token or address" aria-label="Search baskets" />
          {q && <button type="button" className="clearx" aria-label="Clear search" onClick={clearSearch}>×</button>}
          <button type="submit" className="checkbtn">Hedge it</button>
        </form>
        {q.trim() && (
          <div className="results" role="listbox" aria-label="Search results">
            {results.length === 0 && <p className="noresult">No basket matches “{q.trim()}”. Try a name like Bedrock, a token like UNSEEN, or paste an address.</p>}
            {results.map((c) => {
              const ra = analyse(c);
              return (
                <button key={c.address} type="button" className="resultrow" onClick={() => choose(c)}>
                  <TokenIcon src={c.imageUrl || c.legs.find((l) => l.imageUrl)?.imageUrl || null} label={c.name} size={38} />
                  <span className="resultmain"><b>{c.name}</b><small>{c.symbol} · {c.legs.length} tokens · {short(c.address)}{c.byMontra ? " · Made by Montra" : ""}</small></span>
                  {ra ? <span className="resulttop">{pct(ra.topPct)} {ra.top.symbol}</span> : <span className="resulttop dim">no weights</span>}
                </button>
              );
            })}
          </div>
        )}
        <div className="quick">
          {examples.map((c) => {
            const ea = analyse(c);
            return <button key={c.address} type="button" onClick={() => choose(c)}>{c.name}{ea ? ` · ${pct(ea.topPct)} ${ea.top.symbol}` : ""}</button>;
          })}
        </div>
        <p className="stats">
          {loading ? "Loading the live catalogue..." : err ? "" :
            `${stats.total} live Composites from Montra mainnet. Of the ${stats.baskets} baskets with 3 or more tokens, ${stats.overHalf} are more than half one token. That is exactly why the hedge works: short the heavy leg, cover most of the basket.`}
        </p>
        {err && <p className="error">{err}</p>}
      </section>

      <div className="truststrip" aria-label="Where the numbers come from">
        <span><i /><b>Montra</b> mainnet catalogue</span>
        <span><i /><b>EL1Read</b> precompiles, live</span>
        <span><i /><b>HyperCore</b> perp markets</span>
        <span><i /><b>Elysium</b> testnet alpha, chain 99801</span>
      </div>

      {pick && (
        <div className="board" id="board" ref={boardRef}>
          <section className="basket" aria-label="Basket legs">
            <div className="baskethead">
              <div>
                <h2><TokenIcon src={pick.imageUrl || pick.legs.find((l) => l.imageUrl)?.imageUrl || null} label={pick.name} size={44} />{pick.name} <span>{pick.symbol}</span></h2>
                <p className="sub">
                  {pick.legs.length} tokens in the recipe{pick.byMontra ? " · Made by Montra" : ""} · {money(pick.heldUsd)} held
                  {pick.holders != null ? ` · ${pick.holders} holder${pick.holders === 1 ? "" : "s"}` : ""}
                  <br /><button type="button" className="addr" onClick={() => copy(pick.address, "address")}>{short(pick.address)} {copied === "address" ? "copied" : "copy"}</button>
                </p>
              </div>
              <label className="shares">Your amount ($)
                <input type="number" min={0} step={10} value={amountText} onChange={(e) => setAmountText(e.target.value)} onBlur={() => setAmountText(String(amount))} aria-label="Amount in dollars" />
              </label>
            </div>
            {!a && <p className="warn">Montra lists no recipe weights for this basket yet, so there is nothing honest to weigh. Pick another basket above.</p>}
            {a && (
              <>
                <div className="splitbar" aria-label="Where the money goes">
                  {rows.map((r: any, i: number) => (
                    <span key={r.leg.address + i} style={{ width: r.pct + "%", background: SEG[i % SEG.length] }} title={`${r.leg.symbol} ${pct(r.pct)}`} />
                  ))}
                </div>
                <div className="legs">
                  {rows.map((r: any, i: number) => (
                    <div key={r.leg.address + i} className={"legrow" + (i === 0 ? " heaviest" : "")}>
                      <TokenIcon src={r.leg.imageUrl} label={r.leg.symbol} size={42} />
                      <div className="legmain">
                        <b>{r.leg.symbol}</b>{i === 0 && <em>the heavy leg</em>}
                        <span className="legbar"><i style={{ width: Math.min(100, r.pct) + "%", background: SEG[i % SEG.length] }} /></span>
                      </div>
                      <div className="legnums"><b>{pct(r.pct)}</b><span>{money(r.dollars)}</span></div>
                    </div>
                  ))}
                </div>
                <p className="fine">Split of {money(amount)} by recipe weight. Weights are fixed when a Composite is created, so this split does not drift with prices.</p>
              </>
            )}
          </section>

          <aside className="verdictcard" aria-label="Hedge plan">
            {a ? (
              <>
                <div className="verdicthead"><span className="verdictlabel">The hedge plan</span><Stamp a={a} /></div>
                <p className="verdictline">{verdictLine(pick, a)} {a.legs.length} tokens on the label, {a.effectiveBets.toFixed(1)} bets in your hand.</p>
                {hedgeLoading && <p className="fine light">Reading EL1Read precompiles on Elysium testnet: verifying each leg in perpAssetInfo, then mark, oracle and best bid and ask...</p>}
                {hedgeErr && <p className="hedgeerr">{hedgeErr}</p>}
                {plan && (
                  <>
                    <p className="bigpct">{pct(plan.coveredPct)}<span className="bigpctsub"> covered</span></p>
                    <div className="hedgerows">
                      {plan.rows.map((r: any, i: number) => (
                        <div key={i} className={"hedgerow " + r.status}>
                          {r.status === "hedgeable" && <>
                            <b>Short {r.shortUnits.toLocaleString(undefined, { maximumFractionDigits: 6 })} {r.coin}</b>
                            <span>perp index {r.index} · covers {money(r.dollars)} of {r.leg.symbol}</span>
                            <span>mark {money(r.mark)} · oracle {money(r.oracle)} · {r.bid != null || r.ask != null ? `bid ${r.bid != null ? money(r.bid) : "none"} / ask ${r.ask != null ? money(r.ask) : "none"}` : "no live book on testnet"}</span>
                          </>}
                          {r.status === "dollar" && <><b>{r.leg.symbol} {money(r.dollars)}</b><span>{r.note}</span></>}
                          {(r.status === "unhedgeable" || r.status === "unpriced") && <><b>{r.leg.symbol} {money(r.dollars)} stays exposed</b><span>{r.note}</span></>}
                        </div>
                      ))}
                    </div>
                    <dl className="verdictfacts">
                      <div><dt>Hedged by shorts</dt><dd>{money(plan.hedgedDollars)}</dd></div>
                      <div><dt>Residual exposure</dt><dd>{money(plan.residualDollars)}</dd></div>
                      <div><dt>HyperCore block</dt><dd>{hedge.l1Block != null ? hedge.l1Block.toLocaleString() : "unavailable"}</dd></div>
                    </dl>
                    <p className="fine light">{hedge.stale ? "The RPC throttled the fresh read, so these are the last verified prices from the past 30 minutes, not a fresh read. " : ""}Prices read live from EL1Read precompiles on Elysium testnet alpha, chain 99801. Index map built by probing {hedge.probedIndices} perp indices through perpAssetInfo, {hedge.mappedCoins} coins mapped, and each leg here was re-verified live before pricing. Composites and weights are Montra mainnet. Shorts execute on HyperCore when the precompiles reach mainnet; today this is the exact plan, priced live.</p>
                  </>
                )}
                <button type="button" className="copybtn" onClick={() => copy(location.origin + "/?c=" + pick.address, "link")}>
                  {copied === "link" ? "Link copied" : copied === "copy failed" ? "Copy failed, use the address bar" : "Copy link to this hedge"}
                </button>
              </>
            ) : (
              <>
                <div className="verdicthead"><span className="verdictlabel">The hedge plan</span></div>
                <p className="verdictline">No weights published for {pick.name} yet. HedgeBasket will not guess.</p>
              </>
            )}
          </aside>
        </div>
      )}

      <section id="leaderboard" className="leaderboard">
        <div className="sectionhead">
          <h2>Heaviest baskets right now</h2>
          <span className="sub">3 or more tokens, ranked by the top leg</span>
        </div>
        <p className="sub">One and two token baskets are left out. A single token is 100% itself and that tells you nothing. These are the baskets that look spread out and are not. Tap any row to hedge it.</p>
        <div className="boardrows">
          {board.map((r: any, i: number) => (
            <button key={r.composite.address} type="button" className={"boardrow" + (r.composite.address === pickAddr ? " active" : "")} onClick={() => choose(r.composite)}>
              <span className="rank">{i + 1}</span>
              <TokenIcon src={r.composite.imageUrl || r.composite.legs.find((l: Leg) => l.imageUrl)?.imageUrl || null} label={r.composite.name} size={40} />
              <span className="boardmain"><b>{r.composite.name}</b><small>{r.a.legs.length} tokens · {money(r.composite.heldUsd)} held · {short(r.composite.address)}{r.composite.byMontra ? " · Made by Montra" : ""}</small></span>
              <span className="boardbar"><i style={{ width: r.a.topPct + "%" }} /></span>
              <span className="boardtop"><b>{pct(r.a.topPct)} {r.a.top.symbol}</b><small>{r.a.effectiveBets.toFixed(1)} real bets</small></span>
              <Stamp a={r.a} />
            </button>
          ))}
          {!loading && board.length === 0 && <p className="empty">The catalogue came back empty. Refresh in a moment.</p>}
        </div>
      </section>

      <section className="balancedsec">
        <div className="sectionhead"><h2>Actually balanced</h2><span className="sub">Proof it can be done</span></div>
        <div className="cards">
          {balanced.map((r: any) => (
            <button key={r.composite.address} type="button" className="balcard" onClick={() => choose(r.composite)}>
              <span className="balhead"><TokenIcon src={r.composite.imageUrl || r.composite.legs.find((l: Leg) => l.imageUrl)?.imageUrl || null} label={r.composite.name} size={40} /><b>{r.composite.name}</b><Stamp a={r.a} /></span>
              <span className="balnums">{r.a.legs.length} tokens, biggest leg {r.a.top.symbol} at {pct(r.a.topPct)}. That is {r.a.effectiveBets.toFixed(1)} real bets. {short(r.composite.address)}</span>
              <span className="splitbar small">{r.a.shares.map((w: number, i: number) => <span key={i} style={{ width: w * 100 + "%", background: SEG[i % SEG.length] }} />)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="how">
        <h2>How the hedge works</h2>
        <p className="howlede">Most baskets are secretly one token, so one short covers most of the risk. HedgeBasket reads the recipe weights from Montra mainnet, maps each leg to a HyperCore perp from an index map built by probing perpAssetInfo, re-verifies that index live, and prices the short from markPx, oraclePx and bbo, all read live from the EL1Read precompiles on Elysium testnet alpha.</p>
        <ol>
          <li><b>Pick a basket.</b> Search by name, symbol, a token inside it, or paste the contract address. Set your amount.</li>
          <li><b>Read the hedge.</b> Exact short size per leg at the live mark price, and what stays exposed.</li>
          <li><b>Know the limit.</b> Legs with no perp in the probed indices stay plainly unhedgeable. Nothing is estimated from another market.</li>
        </ol>
        <Link className="howbtn" href="/how-it-works">Read the full explanation</Link>
      </section>

      <section className="bento">
        <div className="sectionhead"><h2>Priced by precompiles, not estimates</h2><span className="sub">Five EL1Read reads behind every plan</span></div>
        <div className="bentogrid">
          <article className="bentotile wide"><code>perpAssetInfo · 0x080a</code><h3>Legs mapped to real perps</h3><p>The index map was built by probing perp indices and HIP-3 dex bases through perpAssetInfo, and each leg&apos;s index is re-verified live before pricing. WHYPE maps to HYPE at index 135, KNTQ to knetiq:KNTQ at 140000, tokenized Apple to zigg:AAPL at 110001. No match means no hedge is shown.</p></article>
          <article className="bentotile"><code>markPx · 0x0806</code><h3>Short sizing price</h3><p>Leg dollars divided by the live mark price gives the exact short size.</p></article>
          <article className="bentotile"><code>oraclePx · 0x0807</code><h3>Oracle reference</h3><p>Shown beside the mark so a thin testnet book cannot quietly mislead you.</p></article>
          <article className="bentotile"><code>bbo · 0x080e</code><h3>Best bid and ask</h3><p>If the book is empty, the plan says so instead of pretending liquidity exists.</p></article>
          <article className="bentotile"><code>l1BlockNumber · 0x0809</code><h3>HyperCore block</h3><p>Every plan is stamped with the block its prices were read at.</p></article>
          <article className="bentotile wide"><code>contracts/EL1Read.sol</code><h3>Ready to go onchain</h3><p>The repo ships a raw staticcall adapter with a hedge sizing helper, so a hedged Composite can read prices and size its own hedge when the precompiles reach mainnet.</p></article>
        </div>
      </section>

      <section className="faq">
        <h2>Straight answers</h2>
        <details><summary>Does it really use the Elysium precompiles?</summary><p>Yes. Every hedge request verifies each leg through perpAssetInfo and reads markPx, oraclePx, bbo and l1BlockNumber live on Elysium testnet alpha, chain 99801, with raw ABI calls and no function selector. Run node scripts/verify-precompiles.mjs from the repo to check it yourself.</p></details>
        <details><summary>Why are perp prices testnet while baskets are mainnet?</summary><p>Montra Composites and their recipe weights are mainnet. The EL1Read precompiles are on Elysium testnet alpha until they reach mainnet, and the page labels them that way. The plan is exact; execution on HyperCore follows when the precompiles land.</p></details>
        <details><summary>What happens to a leg with no perp?</summary><p>It stays plainly exposed. Tokenized stocks like wNVDAx and wSPYx have no perp in the probed indices yet, so HedgeBasket shows them as residual exposure instead of estimating a hedge from another market.</p></details>
        <details><summary>Is a hedge a guarantee?</summary><p>No. Funding, basis and liquidation risk are real, and testnet books can be thin. HedgeBasket sizes the offsetting short and shows what remains exposed. It is not financial advice.</p></details>
      </section>

      <section className="closing">
        <h2>Short the heavy leg.<br />Keep the basket.</h2>
        <p>Pick any live Montra Composite and read its exact HyperCore hedge, priced from the EL1Read precompiles in front of you.</p>
        <a className="howbtn" href="#board">Hedge a basket now</a>
      </section>

      <footer>
        <img className="logoimg small" src="/logo.svg" alt="HedgeBasket logo" width={26} height={26} /> HedgeBasket. Your basket has a hedge. Composites from Montra mainnet, perp prices from EL1Read precompiles on Elysium testnet alpha. Built for the Montra Composites competition. Not financial advice.
      </footer>
    </main>
  );
}
