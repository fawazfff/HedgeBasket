import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  metadataBase: new URL("https://hedgebasket.vercel.app"),
  title: "HedgeBasket | Your basket has a hedge",
  description: "One token secretly runs most Montra Composites, so one short can hedge most of the risk. HedgeBasket sizes the exact HyperCore short for every leg, priced live from the EL1Read precompiles on Elysium testnet.",
  applicationName: "HedgeBasket",
  icons: { icon: "/icon.svg", apple: "/apple-icon.svg" },
  openGraph: { title: "HedgeBasket", description: "Your basket has a hedge. Exact HyperCore shorts per Composite leg, read live from EL1Read precompiles.", type: "website", url: "https://hedgebasket.vercel.app", images: [{ url: "/logo.svg", width: 512, height: 512, alt: "HedgeBasket logo" }] },
  twitter: { card: "summary", title: "HedgeBasket", description: "Your basket has a hedge. See the exact short for every leg, priced live from precompiles.", images: ["/logo.svg"] }
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0057ff" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (<html lang="en"><body>{children}</body></html>);
}
