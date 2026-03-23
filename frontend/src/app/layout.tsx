import type { Metadata } from "next";
import "./globals.css";
import Nav from "../components/Nav";

export const metadata: Metadata = {
  title: "HederGuard AI – Token Risk Agent | Hedera",
  description:
    "Autonomous AI agent that analyses Hedera token safety. Get 0–100 risk scores backed by immutable HCS attestations.",
  keywords: ["Hedera", "HCS", "token risk", "AI agent", "HCS-10", "safety score"],
  openGraph: {
    title: "HederGuard AI – Token Risk Agent",
    description: "Autonomous AI agent for Hedera token safety analysis with immutable HCS attestations.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="antialiased">
        <div className="grid-pattern" aria-hidden="true" />
        <div className="animated-bg" aria-hidden="true" />
        <div className="animated-bg-extra" aria-hidden="true" />
        <Nav />
        {children}
      </body>
    </html>
  );
}
