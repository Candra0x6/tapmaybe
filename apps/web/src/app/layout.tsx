import type { Metadata } from "next";
import { DM_Sans, Geist, Geist_Mono } from "next/font/google";
import type { CSSProperties, ReactNode } from "react";
import "@solana/wallet-adapter-react-ui/styles.css";
import "../styles/globals.css";
import { Providers } from "./providers";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-dm-sans",
  display: "swap",
});

const geist = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TapMaybe — Merchant Dashboard & Instant Reward Pay Links",
  description:
    "Merchant POS dashboard and shareable payment links on Solana Devnet with MagicBlock Intel TDX Private Ephemeral Rollups, verifiable VRF free rebates, and NVIDIA / Cloudflare stock rewards.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const fontVars = {
    "--font-display": `${dmSans.style.fontFamily}, ${geist.style.fontFamily}, -apple-system, sans-serif`,
    "--font-body": `${geist.style.fontFamily}, -apple-system, BlinkMacSystemFont, sans-serif`,
    "--font-mono": `${geistMono.style.fontFamily}, ui-monospace, SFMono-Regular, monospace`,
  } as CSSProperties;

  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${geist.variable} ${geistMono.variable}`}
      style={fontVars}
    >
      <body
        className="min-h-dvh bg-white text-[#0A0D12] antialiased selection:bg-[#CCE7FF] selection:text-[#0A0D12]"
        style={{
          fontFamily: "var(--font-body, var(--font-geist), sans-serif)",
        }}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
