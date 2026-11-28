"use client";

import { Suspense, useEffect, useState, use } from "react";
import Link from "next/link";
import { sha256File } from "@/lib/hash";

type ProofDetail = {
  id: string;
  fileSha256: string;
  clientWallet: string;
  signature: string;
  slot?: number;
  blockTime?: number | null;
  chainStatus: "valid" | "unavailable" | "invalid";
  message?: string;
  reason?: string;
};

function VerifyContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [proof, setProof] = useState<ProofDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // State pengujian file lokal
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [calculatingHash, setCalculatingHash] = useState(false);
  const [localHash, setLocalHash] = useState<string | null>(null);
  const [showHashDetail, setShowHashDetail] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function fetchProof() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/proofs/${id}`, { cache: "no-store" });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          throw new Error(errData?.error || "Bukti persetujuan tidak ditemukan.");
        }
        const data: ProofDetail = await res.json();
        if (isMounted) setProof(data);
      } catch (err: unknown) {
        if (isMounted) {
          setErrorMsg(err instanceof Error ? err.message : "Gagal memuat bukti persetujuan.");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchProof();

    return () => {
      isMounted = false;
    };
  }, [id]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFileName(null);
      setLocalHash(null);
      return;
    }

    setSelectedFileName(file.name);
    setCalculatingHash(true);

    try {
      // Perhitungan SHA-256 murni di browser klien, file TIDAK dikirim ke server
      const hash = await sha256File(file);
      setLocalHash(hash);
    } catch {
      alert("Gagal membaca dan menghitung hash berkas lokal.");
    } finally {
      setCalculatingHash(false);
    }
  }

  const isHashMatch =
    proof && localHash
      ? localHash.toLowerCase() === proof.fileSha256.toLowerCase()
      : null;

  if (loading) {
    return (
      <main className="flex-1 flex items-center justify-center p-6 text-neutral-500">
        <p className="text-sm">Memverifikasi bukti persetujuan di Solana Devnet...</p>
      </main>
    );
  }

  if (errorMsg || !proof) {
    return (
      <main className="flex-1 flex items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950">
        <div className="max-w-md w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center shadow-sm">
          <div className="text-red-500 text-3xl mb-3">🔍</div>
          <h2 className="text-lg font-bold text-neutral-900 dark:text-white mb-2">
            Bukti Tidak Ditemukan
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
            {errorMsg || "Permintaan belum disetujui atau ID tidak valid."}
          </p>
          <Link
            href="/"
            className="inline-block py-2 px-4 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-lg text-sm font-medium hover:bg-neutral-300 dark:hover:bg-neutral-700"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );
  }

  const explorerUrl = `https://explorer.solana.com/tx/${encodeURIComponent(
    proof.signature
  )}?cluster=devnet`;

  const formattedBlockTime = proof.blockTime
    ? new Date(proof.blockTime * 1000).toLocaleString("id-ID", {
        timeZoneName: "short",
      })
    : null;

  return (
    <main className="flex-1 p-6 md:p-12 max-w-3xl mx-auto w-full space-y-8">
      {/* Header */}
      <div>
        <Link
          href="/"
          className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          ← Kembali ke Beranda
        </Link>
        <h1 className="text-2xl font-bold text-neutral-900 dark:text-white mt-2">
          Verifikasi Bukti Persetujuan
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
          Pemeriksaan independen catatan persetujuan on-chain Solana Devnet dan kecocokan byte berkas.
        </p>
      </div>

      {/* Pemeriksaan 1: Bukti On-Chain */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            1. Status Bukti di Solana Devnet
          </h2>
          <span
            className={`text-xs px-2.5 py-1 rounded-full font-semibold uppercase ${
              proof.chainStatus === "valid"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                : proof.chainStatus === "unavailable"
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
            }`}
          >
            {proof.chainStatus === "valid"
              ? "✓ Terverifikasi On-Chain"
              : proof.chainStatus === "unavailable"
              ? "RPC Pending / Belum Pasti"
              : "Bukti Tidak Valid"}
          </span>
        </div>

        {proof.chainStatus === "valid" ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Persetujuan wallet terverifikasi pada cluster Solana Devnet. Transaksi memuat instruksi Memo yang sah sesuai spesifikasi aplikasi.
          </p>
        ) : (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            {proof.message || "Bukti transaksi belum dapat dipastikan secara penuh oleh node RPC saat ini."}
          </p>
        )}

        <div className="space-y-3 text-xs">
          <div className="p-3 bg-neutral-100 dark:bg-neutral-800/60 rounded-lg space-y-1">
            <span className="text-neutral-500 font-medium">Alamat Wallet Penandatangan (Klien):</span>
            <div className="font-mono break-all text-neutral-800 dark:text-neutral-200">
              {proof.clientWallet}
            </div>
          </div>

          <div className="p-3 bg-neutral-100 dark:bg-neutral-800/60 rounded-lg space-y-1">
            <span className="text-neutral-500 font-medium">Signature Transaksi:</span>
            <div className="font-mono break-all text-neutral-800 dark:text-neutral-200">
              {proof.signature}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 bg-neutral-100 dark:bg-neutral-800/60 rounded-lg">
              <span className="text-neutral-500">Slot Solana:</span>
              <p className="font-mono font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">
                {proof.slot ?? "—"}
              </p>
            </div>
            <div className="p-3 bg-neutral-100 dark:bg-neutral-800/60 rounded-lg">
              <span className="text-neutral-500">Waktu Blok:</span>
              <p className="font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">
                {formattedBlockTime ?? "—"}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2">
          <a
            href={explorerUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            Buka Transaksi di Solana Explorer (Devnet) ↗
          </a>
        </div>
      </div>

      {/* Pemeriksaan 2: Kecocokan File Lokal */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            2. Uji Kecocokan File Lokal
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Pilih berkas dari perangkat Anda untuk membandingkan isinya dengan versi yang telah disetujui. Berkas <strong>tidak dikirim ke server</strong>; hanya hash SHA-256 yang dihitung di peramban Anda.
          </p>
        </div>

        <div>
          <input
            type="file"
            onChange={handleFileSelect}
            className="w-full text-sm text-neutral-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-neutral-100 dark:file:bg-neutral-800 file:text-neutral-700 dark:file:text-neutral-200 hover:file:bg-neutral-200 dark:hover:file:bg-neutral-700 cursor-pointer"
          />
        </div>

        {calculatingHash && (
          <div className="p-4 text-center text-xs text-neutral-500 animate-pulse bg-neutral-50 dark:bg-neutral-950/60 rounded-xl">
            Menghitung sidik jari SHA-256 dari byte berkas lokal...
          </div>
        )}

        {localHash && !calculatingHash && (
          <div className="space-y-4">
            {/* Kartu Hasil Komparasi */}
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                isHashMatch
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                  : "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200"
              }`}
            >
              <div className="text-xl">
                {isHashMatch ? "✓" : "⚠️"}
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold">
                  {isHashMatch
                    ? "File ini cocok dengan versi yang disetujui."
                    : "File ini berbeda dari versi yang disetujui."}
                </h3>
                <p className="text-xs opacity-90">
                  {isHashMatch
                    ? `Berkas "${selectedFileName}" memiliki susunan byte yang identik persis dengan berkas saat persetujuan ditandatangani.`
                    : `Berkas "${selectedFileName}" memiliki susunan byte yang berbeda dari yang disetujui. Perbedaan ini dapat berupa revisi konten, format ekspor, atau berkas yang berlainan.`}
                </p>
              </div>
            </div>

            {/* Toggle Detail Hash */}
            <div>
              <button
                type="button"
                onClick={() => setShowHashDetail(!showHashDetail)}
                className="text-xs text-neutral-600 dark:text-neutral-400 hover:underline"
              >
                {showHashDetail ? "Sembunyikan rincian hash ▲" : "Lihat rincian perbandingan hash ▼"}
              </button>

              {showHashDetail && (
                <div className="mt-3 p-3 bg-neutral-100 dark:bg-neutral-800/80 rounded-lg space-y-2 text-xs font-mono">
                  <div>
                    <span className="font-sans text-neutral-500 font-medium">Hash Disetujui (On-Chain / Record):</span>
                    <div className="break-all text-neutral-800 dark:text-neutral-200 text-[11px] mt-0.5">
                      {proof.fileSha256}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700">
                    <span className="font-sans text-neutral-500 font-medium">Hash File Anda (Dihitung Lokal):</span>
                    <div className="break-all text-neutral-800 dark:text-neutral-200 text-[11px] mt-0.5">
                      {localHash}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default function VerifyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex-1 flex items-center justify-center p-6 text-neutral-500">
          <p className="text-sm">Memuat verifikasi bukti persetujuan...</p>
        </main>
      }
    >
      <VerifyContent params={params} />
    </Suspense>
  );
}
