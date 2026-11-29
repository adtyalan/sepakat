"use client";

import { useMemo, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { DEVNET_RPC } from "@/lib/network";

/**
 * Context Provider untuk koneksi wallet Solana (Devnet)
 */
export function SolanaProvider({ children }: { children: ReactNode }) {
  const wallets = useMemo(() => [], []);
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || DEVNET_RPC;

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
