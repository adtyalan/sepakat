"use client";

import { Suspense, useEffect, useState, use, useRef } from "react";
import Link from "next/link";
import { formatSol } from "@/lib/money";
import { explorerUrl } from "@/lib/network";
import { sha256File } from "@/lib/hash";
import { isSignature } from "@/lib/signature";
import { ProofLookup } from "@/components/proof-lookup";
import type { TransferReceipt } from "@/lib/transfer-receipt";

type ProofDetail = {
  kind?: "approval";
  id: string;
  protocolVersion: 1 | 2;
  paymentStatus: "paid" | "unverified" | "not_required";
  payment?: { amountLamports: string; recipientWallet: string };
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
  return <VerifyRequest key={id} id={id} />;
}

function VerifyRequest({ id }: { id: string }) {
  const selection = useRef(0);
  const [retry, setRetry] = useState(0);
  const [fileError, setFileError] = useState("");

  const [proof, setProof] = useState<ProofDetail | TransferReceipt | { kind: "unpublished" } | null>(null);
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
        const data = await res.json();
        if (res.status === 404 && data.kind === "unpublished") {
          if (isMounted) setProof({ kind: "unpublished" });
          return;
        }
        if (!res.ok && !(res.status === 422 && data.chainStatus === "invalid")) {
          throw new Error(data.error || "Gagal memeriksa bukti.");
        }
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
  }, [id, retry]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const operation = ++selection.current;
    setLocalHash(null);
    setFileError("");
    setShowHashDetail(false);
    const file = e.target.files?.[0];
    if (!file) {
      setCalculatingHash(false);
      setSelectedFileName(null);
      setLocalHash(null);
      return;
    }

    setSelectedFileName(file.name);
    setCalculatingHash(true);

    try {
      // Perhitungan SHA-256 murni di browser klien, file TIDAK dikirim ke server
      const hash = await sha256File(file);
      if (operation === selection.current) setLocalHash(hash);
    } catch {
      if (operation === selection.current) setFileError("Gagal membaca dan menghitung hash berkas lokal.");
    } finally {
      if (operation === selection.current) setCalculatingHash(false);
    }
  }

  if (loading) {
    return (
      <main className="flex-1 flex items-center justify-center p-6 text-neutral-500">
        <p className="text-sm">Memeriksa bukti di Solana Devnet...</p>
      </main>
    );
  }

  if (errorMsg || !proof) {
    return (
      <main className="flex-1 flex items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950">
        <div className="max-w-md w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center shadow-sm">
          <div className="text-red-500 text-3xl mb-3">🔍</div>
          <h2 className="text-lg font-bold text-neutral-900 dark:text-white mb-2">
            Bukti belum dapat ditampilkan
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
            {errorMsg || "Periksa kembali ID permintaan atau signature transaksi."}
          </p>
          <div className="mb-4 flex justify-center gap-4 text-sm">
            <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Periksa kembali</button>
            {isSignature(id) && <a href={explorerUrl(id)} target="_blank" rel="noreferrer" className="underline">
              Lihat transaksi di Explorer
            </a>}
          </div>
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

  if (proof.kind === "unpublished") {
    return (
      <main className="mx-auto w-full max-w-xl space-y-5 p-6 md:py-12">
        <Link href="/" className="text-sm text-emerald-700 underline">Kembali ke beranda</Link>
        <h1 className="text-2xl font-bold">Belum ada bukti persetujuan publik</h1>
        <p className="text-sm">Periksa ID permintaan. Jika sudah menandatangani lewat Sepakat, buka tautan review untuk mengecek kembali status transaksi.</p>
        <button className="text-sm underline" onClick={() => setRetry(n => n + 1)}>Perbarui status bukti</button>
        <section className="space-y-3 rounded-xl border border-neutral-300 p-5">
          <h2 className="font-semibold">Sudah mengirim SOL?</h2>
          <p className="text-sm">Buka riwayat transaksi di Phantom dan salin signature transfer yang sudah terkirim. Anda bisa melihat tanda terimanya tanpa mengirim SOL lagi.</p>
          <ProofLookup transferOnly />
        </section>
      </main>
    );
  }

  if (proof.kind === "transfer") return <TransferReceiptView receipt={proof} />;

  const isHashMatch = localHash !== null && localHash.toLowerCase() === proof.fileSha256.toLowerCase();
  const verifiedMatch = isHashMatch && proof.chainStatus === "valid"
    && (proof.protocolVersion === 1 || proof.paymentStatus === "paid");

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
            Persetujuan wallet terverifikasi di Solana Devnet.
          </p>
        ) : (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            {proof.reason ? "Bukti tidak valid · " + proof.reason : proof.message}
            <button className="ml-2 underline" onClick={() => setRetry(n => n + 1)}>Periksa kembali</button>
          </p>
        )}

        <section className="rounded-lg border border-neutral-300 p-3 text-sm space-y-1">
          <h3 className="font-semibold">Pembayaran</h3>
          {proof.protocolVersion === 1 ? "Persetujuan saja (v1)"
            : proof.paymentStatus === "paid" && proof.chainStatus === "valid" && proof.payment
            ? <><p>Dibayar · {formatSol(proof.payment.amountLamports)} SOL Devnet</p>
                <p className="break-all">Penerima · {proof.payment.recipientWallet}</p></>
            : "Pembayaran belum terverifikasi."}
        </section>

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
            href={explorerUrl(proof.signature)}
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

        {fileError && <p role="alert" className="text-red-700">{fileError}</p>}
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
                verifiedMatch
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                  : "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200"
              }`}
            >
              <div className="text-xl">
                {verifiedMatch ? "✓" : "⚠️"}
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold">
                  {verifiedMatch
                    ? (proof.protocolVersion === 2 ? "File cocok dengan versi yang disetujui dan dibayar." : "File cocok dengan versi yang disetujui.")
                    : isHashMatch ? "Hash cocok dengan record aplikasi. Bukti on-chain belum terverifikasi."
                    : "Hash file berbeda dari record aplikasi."}
                </h3>
                <p className="text-xs opacity-90">
                  Berkas yang diperiksa · {selectedFileName}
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
                    <span className="font-sans text-neutral-500 font-medium">Hash pada record aplikasi</span>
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

function TransferReceiptView({ receipt }: { receipt: TransferReceipt }) {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-6 md:py-12">
      <Link href="/" className="text-sm text-emerald-700 underline">Kembali ke beranda</Link>
      <h1 className="text-2xl font-bold">Tanda terima transfer SOL Devnet</h1>
      <section className="space-y-4 rounded-xl border border-neutral-300 p-5">
        <p className="text-xl font-semibold">{formatSol(receipt.amountLamports)} SOL</p>
        <p className="text-sm">Transfer berhasil dan sudah mencapai status finalized.</p>
        <dl className="space-y-3 text-sm">
          <div><dt>Pengirim</dt><dd className="break-all font-mono">{receipt.sender}</dd></div>
          <div><dt>Penerima</dt><dd className="break-all font-mono">{receipt.recipient}</dd></div>
          <div><dt>Biaya jaringan</dt><dd>{formatSol(receipt.feeLamports)} SOL</dd></div>
          <div><dt>Slot</dt><dd>{receipt.slot}</dd></div>
          {receipt.blockTime !== null && <div><dt>Waktu transaksi</dt>
            <dd>{new Date(receipt.blockTime * 1000).toLocaleString("id-ID", { timeZoneName: "short" })}</dd>
          </div>}
          <div><dt>Signature</dt><dd className="break-all font-mono">{receipt.signature}</dd></div>
        </dl>
        <a href={explorerUrl(receipt.signature)} target="_blank" rel="noreferrer" className="inline-block text-sm text-emerald-700 underline">
          Buka transaksi di Solana Explorer
        </a>
      </section>
      <p className="text-sm">Tanda terima ini menunjukkan pengiriman SOL antara kedua wallet. Untuk memeriksa persetujuan versi karya, gunakan ID permintaan Sepakat.</p>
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
