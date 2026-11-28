"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WalletButton } from "@/components/wallet-button";

export default function Home() {
  const router = useRouter();
  const [verifyId, setVerifyId] = useState("");

  function handleVerifySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!verifyId.trim()) return;
    router.push(`/verify/${verifyId.trim()}`);
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* Navigation Bar */}
      <header className="border-b border-neutral-200 dark:border-neutral-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-bold text-lg text-emerald-600 dark:text-emerald-400">
            🤝 Sepakat
          </span>
          <span className="text-xs px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded font-medium">
            Devnet
          </span>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:text-emerald-600 transition-colors"
          >
            Masuk Freelancer
          </Link>
          <WalletButton />
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-4xl mx-auto px-6 py-16 flex flex-col items-center text-center justify-center space-y-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-full text-xs text-emerald-800 dark:text-emerald-300">
          <span>🛡️</span> Verifikasi Persetujuan Karya Berbasis SHA-256 & Solana
        </div>

        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-neutral-900 dark:text-white max-w-2xl">
          Buktikan versi karya yang telah disetujui, tanpa keraguan.
        </h1>

        <p className="text-base md:text-lg text-neutral-600 dark:text-neutral-400 max-w-xl">
          Sepakat menghubungkan file karya freelancer dengan tanda tangan wallet klien di Solana Memo, mengeliminasi sengketa revisi berkas.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 pt-4">
          <Link
            href="/new"
            className="py-3 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm transition-colors shadow-sm"
          >
            Buat Permintaan Persetujuan →
          </Link>
          <Link
            href="/login"
            className="py-3 px-6 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-medium rounded-xl text-sm transition-colors"
          >
            Masuk ke Akun Tim
          </Link>
        </div>

        {/* Form Cek Bukti Verifikasi Cepat */}
        <div className="w-full max-w-md pt-4">
          <form
            onSubmit={handleVerifySubmit}
            className="flex gap-2 p-1.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl"
          >
            <input
              type="text"
              required
              value={verifyId}
              onChange={(e) => setVerifyId(e.target.value)}
              placeholder="Masukkan UUID ID Permintaan..."
              className="flex-1 px-3 py-2 text-xs bg-transparent text-neutral-900 dark:text-white focus:outline-none font-mono"
            />
            <button
              type="submit"
              className="py-2 px-4 bg-neutral-800 hover:bg-neutral-900 text-white text-xs font-semibold rounded-lg dark:bg-neutral-200 dark:text-neutral-900 dark:hover:bg-white transition-colors"
            >
              Cek Bukti
            </button>
          </form>
          <p className="text-[11px] text-neutral-500 mt-1.5">
            Verifikasi publik tanpa login untuk memeriksa status transaksi dan hash file.
          </p>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-10 text-left w-full">
          <div className="p-5 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-900/60 shadow-sm space-y-2">
            <div className="text-xl">🔒</div>
            <h3 className="font-semibold text-neutral-900 dark:text-white text-sm">
              Integritas Byte File
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Hash SHA-256 dihitung secara independen di server dan browser. Tidak ada file yang tertukar.
            </p>
          </div>

          <div className="p-5 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-900/60 shadow-sm space-y-2">
            <div className="text-xl">⚡</div>
            <h3 className="font-semibold text-neutral-900 dark:text-white text-sm">
              Solana Devnet Memo
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Persetujuan klien ditandatangani langsung melalui wallet dan dicatat on-chain secara transparan.
            </p>
          </div>

          <div className="p-5 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-900/60 shadow-sm space-y-2">
            <div className="text-xl">🔍</div>
            <h3 className="font-semibold text-neutral-900 dark:text-white text-sm">
              Verifikasi Tanpa Login
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Klien cukup membuka tautan review untuk memeriksa file dan menandatangani persetujuan.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-200 dark:border-neutral-800 py-6 text-center text-xs text-neutral-500">
        Sepakat — Prototipe Dev3pack Global Hackathon 2026.
      </footer>
    </div>
  );
}
