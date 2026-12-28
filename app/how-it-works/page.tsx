import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = {
  title: "How HedgeBasket works | EL1Read precompile hedges",
  description: "Why concentration makes a basket hedgeable, how perpAssetInfo maps legs to HyperCore perps, and how mark, oracle and BBO precompile reads size each short.",
};
export default function HowItWorks() {
  return (
    <main>
      <header className="top"><nav className="pillnav">
        <Link className="brand" href="/"><img className="logoimg" src="/logo.svg" alt="HedgeBasket logo" width={36} height={36} />HedgeBasket</Link>
        <span className="navlinks"><Link href="/#leaderboard">Heaviest baskets</Link><Link href="/how-it-works">How it works</Link></span>
        <Link className="cta" href="/">Hedge a basket</Link>
      </nav></header>

      <section className="howhero">
        <p className="badge"><b>Plain words</b><i /> Yes, it uses the precompiles</p>
        <h1>How the hedge works</h1>
        <p className="lede">Most Montra Composites are secretly one token. Bedrock is 55.8% WHYPE, Montq is 84.1% USDC, 4 Friend is 70.2% UNSEEN. That concentration is a risk, and it is also what makes the basket hedgeable: short the heavy legs on HyperCore and most of the basket is covered.</p>
      </section>

      <section className="steps">
        <article><span>1</span><h2>Weigh the basket</h2><p>Recipe weights come live from Montra&apos;s mainnet catalogue. Your amount splits by weight, so $100 of Bedrock is $55.84 of WHYPE, $28.21 of KNTQ and $15.95 of MONTRA.</p></article>
        <article><span>2</span><h2>Map legs to perps</h2><p>The index map was built by probing perpAssetInfo, precompile 0x080a, across perp indices and HIP-3 dex bases, and each leg is re-verified live at that index before pricing. WHYPE maps to the HYPE perp at index 135, KNTQ to knetiq:KNTQ at 140000, tokenized Apple to zigg:AAPL at 110001. No match, no hedge shown.</p></article>
        <article><span>3</span><h2>Price from precompiles</h2><p>markPx 0x0806, oraclePx 0x0807 and bbo 0x080e are read live on Elysium testnet, chain 99801, with the HyperCore block from l1BlockNumber 0x0809. Raw prices scale by 10 to the power of 6 minus szDecimals.</p></article>
        <article><span>4</span><h2>Size the short</h2><p>Short units are simply leg dollars divided by mark price. On Bedrock that covers the WHYPE and KNTQ legs, about 84% of the basket. MONTRA has no perp in the probed indices, so it stays plainly exposed.</p></article>
      </section>

      <section className="how">
        <h2>Honest limits, in plain words</h2>
        <ol>
          <li><b>Testnet alpha prices.</b> Composites and weights are Montra mainnet. Perp prices are read from the EL1Read precompiles on Elysium testnet until they land on mainnet, and the page labels them that way. Testnet books can be thin: HYPE shows a bid and no ask, KNTQ marks at exactly $1.00 with an empty book.</li>
          <li><b>Unhedgeable means unhedgeable.</b> Tokenized stocks like wNVDAx and wSPYx have no perp in the probed indices yet, so HedgeBasket shows them as residual exposure instead of estimating a hedge from another market.</li>
          <li><b>Dollar legs need nothing.</b> A USDC leg is already dollars. Montq is 84.1% USDC, so most of it needs no short at all.</li>
          <li><b>The contract is in the repo.</b> contracts/EL1Read.sol wraps the same precompiles with raw staticcalls and no function selector, ready for a hedged Composite to read prices onchain when the precompiles reach mainnet.</li>
        </ol>
        <p className="fine">If the precompiles do not answer, HedgeBasket hides the hedge sizes rather than guessing. Built for the Montra Composites competition. Not financial advice, and a hedge is not a guarantee: funding, basis and liquidation risk are real.</p>
        <Link className="howbtn" href="/">Hedge Bedrock, the 55.8% WHYPE basket</Link>
      </section>
      <footer><img className="logoimg small" src="/logo.svg" alt="HedgeBasket logo" width={26} height={26} /> HedgeBasket. Your basket has a hedge. <Link href="/">Back to the hedge</Link></footer>
    </main>
  );
}
