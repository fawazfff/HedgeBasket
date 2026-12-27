# HedgeBasket submission pack

Do not submit until Fawaz gives the go-ahead. STOP before the final submit click. No X post without his go-ahead.

## Name
HedgeBasket

## One line
Your basket has a hedge. HedgeBasket sizes the exact HyperCore short for every Montra Composite leg, priced live from the EL1Read precompiles.

## Description
One token secretly runs most Composites. Bedrock, made by Montra itself, is 55.8% WHYPE. Montq is 84.1% USDC. 4 Friend is 68.8% UNSEEN. Of the 37 live baskets with 3 or more tokens, 15 are more than half one token. That concentration is a risk, and it is also what makes a basket hedgeable: short the heavy legs and most of the basket is covered.

HedgeBasket weighs all 60 live Composites from Montra's mainnet catalogue, splits your amount by recipe weight, maps each leg to a HyperCore perp, and sizes the exact short. On $100 of Bedrock it shorts about 0.81 HYPE and 28.3 KNTQ, covering 84% of the basket. The MONTRA leg has no perp yet, so it stays plainly exposed.

Yes, it uses the Elysium precompiles. The server probes perpAssetInfo (0x080a) across perp indices and HIP-3 dex bases to map coins, then reads markPx (0x0806), oraclePx (0x0807), bbo (0x080e) and l1BlockNumber (0x0809) live on Elysium testnet alpha, chain 99801, with raw ABI calls and no function selector. WHYPE maps to the HYPE perp at index 135, KNTQ to knetiq:KNTQ at 140000, tokenized Apple to zigg:AAPL at 110001. The page shows the HyperCore block, mark, oracle and best bid and ask for every hedge.

Honest limits are on the page: Composites are mainnet, perp prices are testnet alpha until the precompiles reach mainnet, legs with no perp stay unhedgeable instead of estimated, and if the precompiles do not answer the hedge sizes are hidden. The repo also ships contracts/EL1Read.sol, a raw staticcall adapter with a hedge sizing helper, ready for a hedged Composite to read prices onchain when the precompiles land on mainnet.

## Links (fill after deploy, do not fake)
- Live app: PENDING DEPLOY. https://hedgebasket.vercel.app returned 404 when checked 28 Dec 2026, so the Vercel project still needs importing from the GitHub repo (root directory, Next.js preset, no env vars) and deployment protection off.
- GitHub: https://github.com/fawazfff/HedgeBasket (public)

## Why it is different from my other entries
HarvestMate is rewards. TwinCheck is basket identity. LeaveBehind is redeeming around a frozen leg. HedgeBasket is the opposite direction: staying in the basket and cancelling its risk with HyperCore shorts priced from EL1Read precompiles. Different problem, different Montra and Elysium surface, different design.

## Design
Dark finance-dashboard style modelled on Financetek, a free Framer template: https://www.framer.com/marketplace/templates/financetek/ (true-black, floating glass nav, live-demo hero, trust strip, bento, FAQ, closing CTA), in Montra colours. Distinct from HarvestMate, LeaveBehind and TwinCheck.

## Demo
demo/hedgebasket-demo.mp4, flowing karaoke captions, about 75 seconds. Voice: Kokoro-82M open-source TTS (the local engine family VoiceStudio bundles as its free ElevenLabs alternative), distinct bm_george voice. No ElevenLabs. Cover: assets/cover.png. Gallery: assets/screenshot-desktop.png, assets/screenshot-mobile.png, assets/screenshot-leaderboard.png.

## X post draft (do not post without Fawaz's go-ahead)
See demo/X-CAPTION.md.
