// Live check: eth_call the EL1Read precompiles on Elysium testnet and
// print what comes back. Run: node scripts/verify-precompiles.mjs
import { PRECOMPILES, TESTNET_RPC, decodePerpAssetInfo, decodeUint, decodeBbo, priceFromRaw } from "../lib/hedge.mjs";

async function ethCall(to, data) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(TESTNET_RPC, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 HedgeBasket" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
      });
      const json = await res.json();
      if (json.result && json.result !== "0x") return json.result;
      if (json.error) return null;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  return null;
}
const u32 = (n) => "0x" + n.toString(16).padStart(64, "0");

const block = await ethCall(PRECOMPILES.l1BlockNumber, "0x");
console.log("chain 99801, HyperCore block:", block ? Number(decodeUint(block)) : "UNAVAILABLE");
for (const index of [3, 4, 135, 110001, 140000]) {
  const infoHex = await ethCall(PRECOMPILES.perpAssetInfo, u32(index));
  const info = infoHex ? decodePerpAssetInfo(infoHex) : null;
  if (!info) { console.log(index, "no perpAssetInfo"); continue; }
  const [markHex, oracleHex, bboHex] = await Promise.all([
    ethCall(PRECOMPILES.markPx, u32(index)),
    ethCall(PRECOMPILES.oraclePx, u32(index)),
    ethCall(PRECOMPILES.bbo, u32(index)),
  ]);
  const bbo = bboHex ? decodeBbo(bboHex) : null;
  console.log(
    index, info.coin, "szDecimals", info.szDecimals, "maxLeverage", info.maxLeverage,
    "| mark $", priceFromRaw(markHex ? decodeUint(markHex) : null, info.szDecimals),
    "| oracle $", priceFromRaw(oracleHex ? decodeUint(oracleHex) : null, info.szDecimals),
    "| bbo", bbo ? [priceFromRaw(bbo.bidRaw, info.szDecimals), priceFromRaw(bbo.askRaw, info.szDecimals)] : "unavailable"
  );
}
console.log("DONE");
