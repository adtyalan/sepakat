"use client";

import dynamic from "next/dynamic";

/**
 * Tombol Wallet Multi Button dari Solana Wallet Adapter dengan rendering khusus client (tanpa SSR)
 */
const Button = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((module) => module.WalletMultiButton),
  { ssr: false }
);

export function WalletButton() {
  return <Button />;
}
