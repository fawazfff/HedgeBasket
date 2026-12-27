# HedgeBasket

Your basket has a hedge.

One token secretly runs most Montra Composites. Bedrock is 55.8% WHYPE, Montq is 84.1% USDC, 4 Friend is 68.8% UNSEEN. That concentration is a risk, and it is also what makes a basket hedgeable: short the heavy legs on HyperCore and most of the basket is covered.

HedgeBasket weighs every live Composite, maps each leg to a HyperCore perp, and sizes the exact short per leg from live precompile prices.

## Design

Dark finance-dashboard style modelled on Financetek, a free Framer template (https://www.framer.com/marketplace/templates/financetek/): true-black background, floating glass nav, live-demo hero, trust strip, bento grid, FAQ and closing CTA, recoloured with Montra's blue, orange, green and lime. The dashboard itself is the live product, not a screenshot.

## Does it use the Elysium precompiles?

Yes. The server reads the EL1Read precompiles on Elysium testnet (chain 99801, alpha) on every hedge request:

| Precompile | Address | Use |
| --- | --- | --- |
| markPx | `0x0000000000000000000000000000000000000806` | Short sizing price |
| oraclePx | `0x0000000000000000000000000000000000000807` | Oracle reference |
| l1BlockNumber | `0x0000000000000000000000000000000000000809` | HyperCore block shown on the page |
| perpAssetInfo | `0x000000000000000000000000000000000000080a` | Probes perp indices to map coins |
| bbo | `0x000000000000000000000000000000000000080e` | Best bid and ask |

Calls use raw ABI arguments with no function selector, the same as HyperEVM. Prices decode with `10^(6 - szDecimals)`.

Verified live on 27 Dec 2026: HyperCore block 830,723,682, HYPE perp index 135 mark $69.267, knetiq:KNTQ index 140000, zigg:AAPL index 110001 mark $201.18, BTC index 3, ETH index 4. Run it yourself:

```bash
node scripts/verify-precompiles.mjs
```

## Honest limits

- Composites and weights are Montra mainnet. Perp prices are Elysium testnet alpha until the precompiles reach mainnet, and the page labels them that way.
- A leg with no perp in the probed indices (perp 0 to 159 plus HIP-3 dex bases) stays plainly unhedgeable. Tokenized stocks like wNVDAx and wSPYx are residual exposure today, not estimated hedges.
- Dollar legs (USDC) need no hedge.
- If the precompiles do not answer, hedge sizes are hidden rather than guessed.
- Testnet books can be thin. HYPE shows a bid and no ask, KNTQ marks at exactly $1.00 with an empty book. The page says so.

## The contract

`contracts/EL1Read.sol` wraps the same precompiles with raw staticcalls, plus a `hedgeSize1e6` helper. When the precompiles reach mainnet, a hedged Composite can read prices and size its hedge onchain with this adapter.

## Run it

```bash
npm install
npm run build
npm start
npm test
```

Search any basket by name, symbol, a token inside it, or contract address. Set your amount and read the hedge plan: short size per leg, covered percent, residual exposure, and the live HyperCore block.

Built for the Montra Composites competition. Not financial advice.
