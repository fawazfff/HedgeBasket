import { NextResponse } from "next/server";
// @ts-ignore plain mjs helpers, tested in tests/
import { PRECOMPILES, TESTNET_RPC, TESTNET_CHAIN_ID, PERP_INDICES, decodeUint } from "../../../lib/hedge.mjs";
export const dynamic = "force-dynamic";

// Health check. Shallow by default (app is up, config is sane) so it is
// safe to poll. ?deep=1 also probes both upstreams with short timeouts:
// the EL1Read l1BlockNumber precompile and the Montra catalogue. Deep
// returns 503 only when both upstreams are down; one down is "degraded"
// with a 200, matching what the page can still do with stale fallbacks.

async function probeRpc() {
  try {
    const res = await fetch(TESTNET_RPC, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 HedgeBasket" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: PRECOMPILES.l1BlockNumber, data: "0x" }, "latest"] }),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    const json = await res.json();
    const block = typeof json.result === "string" ? decodeUint(json.result) : null;
    return block != null ? { ok: true, l1Block: Number(block) } : { ok: false };
  } catch {
    return { ok: false };
  }
}

async function probeMontra() {
  try {
    const res = await fetch("https://api.montramarkets.xyz/api/composites?show=all&sort=held&limit=1", {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, status: res.status };
    const json = await res.json();
    return { ok: Array.isArray(json.composites), composites: json.totals?.composites ?? null };
  } catch {
    return { ok: false };
  }
}

export async function GET(req: Request) {
  const base = {
    service: "hedgebasket",
    chainId: TESTNET_CHAIN_ID,
    mappedCoins: Object.keys(PERP_INDICES).length,
    checkedAt: new Date().toISOString(),
  };
  if (new URL(req.url).searchParams.get("deep") !== "1")
    return NextResponse.json({ ok: true, status: "ok", ...base }, { headers: { "cache-control": "no-store" } });
  const [rpc, montra] = await Promise.all([probeRpc(), probeMontra()]);
  const status = rpc.ok && montra.ok ? "ok" : rpc.ok || montra.ok ? "degraded" : "down";
  return NextResponse.json(
    { ok: status !== "down", status, ...base, upstreams: { elysiumRpc: rpc, montra } },
    { status: status === "down" ? 503 : 200, headers: { "cache-control": "no-store" } }
  );
}
