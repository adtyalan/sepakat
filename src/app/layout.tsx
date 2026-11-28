import type { Metadata } from "next";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";
import { SolanaProvider } from "@/components/solana-provider";

export const metadata: Metadata = {
  title: "Sepakat — Bukti Persetujuan Karya di Solana Devnet",
  description: "Membantu freelancer dan klien membuktikan versi karya yang telah disetujui melalui Solana Devnet",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}
