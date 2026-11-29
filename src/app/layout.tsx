import type { Metadata } from "next";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";
import { SolanaProvider } from "@/components/solana-provider";
import { FreelancerSessionProvider } from "@/components/freelancer-session";

export const metadata: Metadata = {
  title: "Sepakat — Setujui & Bayar di Solana Devnet",
  description: "Membantu freelancer dan klien memeriksa versi karya dan bukti pembayaran SOL Devnet",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">
        <FreelancerSessionProvider>
          <SolanaProvider>{children}</SolanaProvider>
        </FreelancerSessionProvider>
      </body>
    </html>
  );
}
