"use client";

import { Suspense, useEffect, useState, use, useSyncExternalStore } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletButton } from "@/components/wallet-button";
import { ApproveButton } from "@/components/approve-button";
import { PaymentButton } from "@/components/payment-button";
import { formatSol } from "@/lib/money";
import type { ApprovalTerms, PublicAttempt } from "@/lib/payment";
import { sha256File } from "@/lib/hash";

type RequestDetail = ApprovalTerms & {
  attempt: PublicAttempt | null;
  payment_status: string;
  approval_signature: string | null;
  id: string;
  title: string;
  file_name: string;
  file_mime: string;
  file_size: number;
  file_sha256: string;
  client_wallet: string;
  status: "pending" | "approved";
  signedUrl: string;
};

function getHashToken(): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.hash.slice(1));
  return params.get("token") || "";
}

function subscribeHash(callback: () => void): () => void {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function emptySubscribe() {
  return () => {};
}

function ReviewContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);


  // Sinkronisasi status client & hash URL tanpa effect cascading renders
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const token = useSyncExternalStore(subscribeHash, getHashToken, () => "");

  return <ReviewRequest key={id + ":" + token} id={id} token={token} isClient={isClient} />;
}

function ReviewRequest({ id, token, isClient }: { id: string; token: string; isClient: boolean }) {
  const wallet = useWallet();
  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Status unduhan & verifikasi byte file
  const [downloadingFile, setDownloadingFile] = useState(false);
  const [localHash, setLocalHash] = useState<string | null>(null);
  const [hashMatches, setHashMatches] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Checkbox persetujuan
  const [consent, setConsent] = useState(false);
  const [approvedSig, setApprovedSig] = useState<string | null>(null);

  // Fetch metadata permintaan setelah token diperoleh
  useEffect(() => {
    if (!isClient || !token || !id) return;

    let isMounted = true;
    async function fetchDetail() {
      try {
        const response = await fetch(`/api/requests/${id}`, {
          headers: { "X-Review-Token": token },
          cache: "no-store",
        });

        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error || "Gagal memuat karya dari server.");
        }

        const data: RequestDetail = await response.json();
        if (isMounted) {
          setDetail(data);

        }
      } catch (err: unknown) {
        if (isMounted) {
          setFetchError(err instanceof Error ? err.message : "Gagal memuat permintaan.");
        }
      }
    }

    fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [id, token, isClient]);

  // Unduh byte file asli dan verifikasi SHA-256 lokal
  useEffect(() => {
    if (!detail?.signedUrl) return;

    let objectUrl: string | null = null;
    let isCancelled = false;

    async function inspectFile() {
      setDownloadingFile(true);
      try {
        const res = await fetch(detail!.signedUrl, { cache: "no-store" });
        if (!res.ok) throw new Error("Gagal mengunduh file asli.");

        const blob = await res.blob();
        if (isCancelled) return;

        // Hitung SHA-256 di browser via Web Crypto
        const calculatedHash = await sha256File(blob);
        if (isCancelled) return;

        setLocalHash(calculatedHash);
        const matches = calculatedHash.toLowerCase() === detail!.file_sha256.toLowerCase();
        setHashMatches(matches);

        // Buat Object URL untuk preview jika PNG atau JPEG
        if (detail!.file_mime.startsWith("image/")) {
          objectUrl = URL.createObjectURL(blob);
          setPreviewUrl(objectUrl);
        }
      } catch {
        if (!isCancelled) {
          setFetchError("Gagal memverifikasi integritas file asli.");
        }
      } finally {
        if (!isCancelled) setDownloadingFile(false);
      }
    }

    inspectFile();

    return () => {
      isCancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [detail]);

  const connectedWalletStr = wallet.publicKey?.toBase58();
  const isWalletMatched = connectedWalletStr === detail?.client_wallet;

  const isMissingToken = isClient && !token;
  const errorMsg =
    fetchError ||
    (isMissingToken
      ? "Tautan review tidak lengkap. Parameter token undangan (#token=...) tidak ditemukan."
      : null);

  const isLoading = isClient && Boolean(token) && !detail && !errorMsg;

  if (!isClient || isLoading) {
    return (
      <main className="flex-1 flex items-center justify-center p-6 text-neutral-500">
        <p className="text-sm">Memuat informasi permintaan karya...</p>
      </main>
    );
  }

  if (errorMsg || !detail) {
    return (
      <main className="flex-1 flex items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950">
        <div className="max-w-md w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center shadow-sm">
          <div className="text-red-500 text-3xl mb-3">⚠️</div>
          <h2 className="text-lg font-bold text-neutral-900 dark:text-white mb-2">
            Akses Tidak Valid
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">{errorMsg}</p>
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

  return (
    <main className="flex-1 p-6 md:p-12 max-w-3xl mx-auto w-full space-y-8">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Peninjauan & Persetujuan Klien
          </span>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-white mt-1">
            {detail?.title}
          </h1>
          <p className="text-xs text-neutral-500 mt-1">ID: {detail?.id}</p>
        </div>
        <div>
          <WalletButton />
        </div>
      </div>

      {/* Status Persetujuan */}
      {detail?.status === "approved" || approvedSig ? (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl space-y-2">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold">
            <span>✓</span> {detail.protocol_version === 2 ? "Disetujui & Dibayar" : "Persetujuan saja"}
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-300">
            Buka bukti untuk memeriksa transaksi di Solana Devnet.
          </p>
          {(approvedSig || detail.approval_signature) && (
            <div className="text-xs font-mono break-all text-neutral-700 dark:text-neutral-300">
              Signature: {approvedSig || detail.approval_signature}
            </div>
          )}
          <div className="pt-2">
            <Link
              href={`/verify/${detail?.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
            >
              Lihat Bukti & Uji Verifikasi Berkas (Halaman Verifikasi) ↗
            </Link>
          </div>
        </div>
      ) : null}

      {/* Bagian 1: File & Hash */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-5">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
          1. Periksa Isi File Asli
        </h2>

        {/* Preview File */}
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 bg-neutral-50 dark:bg-neutral-950/60 flex flex-col items-center justify-center min-h-48">
          {downloadingFile ? (
            <p className="text-xs text-neutral-500 animate-pulse">Mengunduh byte file asli dan menghitung SHA-256...</p>
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={detail?.file_name}
              className="max-h-80 max-w-full rounded-lg object-contain shadow-sm"
            />
          ) : (
            <div className="text-center space-y-2">
              <div className="text-3xl">📄</div>
              <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                {detail?.file_name}
              </p>
              <a
                href={detail?.signedUrl}
                target="_blank"
                rel="noreferrer"
                download={detail?.file_name}
                className="inline-block py-1.5 px-3 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-xs font-medium rounded-lg text-neutral-800 dark:text-neutral-200 transition-colors"
              >
                Unduh / Buka Dokumen Asli ↗
              </a>
            </div>
          )}
        </div>

        {/* Informasi Detail File & Hash */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3 bg-neutral-100 dark:bg-neutral-800/60 rounded-lg">
            <span className="text-neutral-500">Nama & Ukuran Berkas:</span>
            <p className="font-medium text-neutral-900 dark:text-white mt-0.5">
              {detail?.file_name} ({((detail?.file_size || 0) / 1024).toFixed(1)} KB)
            </p>
          </div>
          <div className="p-3 bg-neutral-100 dark:bg-neutral-800/60 rounded-lg">
            <span className="text-neutral-500">Status Integritas Hash:</span>
            <p className="font-medium mt-0.5">
              {downloadingFile ? (
                <span className="text-neutral-500">Menghitung hash...</span>
              ) : hashMatches ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  ✓ File Cocok dengan Server (Byte Valid)
                </span>
              ) : (
                <span className="text-red-600 font-semibold">✗ Hash Tidak Cocok!</span>
              )}
            </p>
          </div>
        </div>

        <div className="text-xs space-y-1">
          <div className="text-neutral-500 font-medium">Sidik Jari SHA-256 (Dihitung Lokal):</div>
          <div className="p-2 bg-neutral-100 dark:bg-neutral-800/80 rounded font-mono break-all text-[11px] text-neutral-700 dark:text-neutral-300">
            {localHash || "Sedang memeriksa..."}
          </div>
        </div>
      </div>

      {/* Bagian 2: Wallet Klien */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
          2. Verifikasi Wallet Klien
        </h2>

        <div className="text-xs space-y-1">
          <span className="text-neutral-500">Wallet klien / pembayar</span>
          <div className="p-2 bg-neutral-100 dark:bg-neutral-800/80 rounded font-mono break-all text-[11px] text-neutral-800 dark:text-neutral-200">
            {detail?.client_wallet}
          </div>
        </div>

        <div className="text-xs">
          {!connectedWalletStr ? (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg text-amber-800 dark:text-amber-300">
              Silakan hubungkan wallet klien Anda menggunakan tombol di atas untuk melanjutkan.
            </div>
          ) : isWalletMatched ? (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg text-emerald-800 dark:text-emerald-300 font-medium">
              ✓ Wallet terhubung cocok dengan wallet klien pada permintaan ini.
            </div>
          ) : (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-red-800 dark:text-red-300">
              ⚠️ Wallet yang terhubung ({connectedWalletStr.slice(0, 4)}...{connectedWalletStr.slice(-4)}) berbeda dari wallet klien. Harap ganti akun di wallet Anda.
            </div>
          )}
        </div>
      </div>

      {detail.protocol_version === 2 && detail.amount_lamports && (
        <section className="rounded-2xl border border-neutral-300 p-6 space-y-2 text-sm">
          <h2 className="font-semibold">Tagihan freelancer</h2>
          <p className="text-lg font-bold">{formatSol(detail.amount_lamports)} {detail.payment_asset} Devnet</p>
          <p>Wallet penerima</p>
          <p className="break-all font-mono text-xs">{detail.recipient_wallet}</p>
          <p className="text-xs">Biaya jaringan dibayar terpisah oleh klien.</p>
        </section>
      )}

      {/* Bagian 3: Persetujuan & Penandatanganan On-Chain */}
      {detail?.status !== "approved" && !approvedSig && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-5">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            3. Berikan Persetujuan
          </h2>

          <label className="flex items-start gap-3 cursor-pointer text-sm text-neutral-800 dark:text-neutral-200">
            <input
              type="checkbox"
              checked={consent}
              disabled={!hashMatches}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
            />
            <span>
              {detail.protocol_version === 2 && detail.amount_lamports
                ? "Saya menyetujui versi file ini dan mengizinkan pembayaran " + formatSol(detail.amount_lamports) + " SOL Devnet ke wallet penerima di atas. Saya menanggung biaya jaringan."
                : "Saya menyetujui versi file ini di Solana Devnet (persetujuan saja)."}
            </span>
          </label>

          {detail.protocol_version === 2 ? (
            <PaymentButton terms={detail} initial={detail.attempt} token={token}
              confirmed={consent && hashMatches} onSuccess={setApprovedSig} />
          ) : <ApproveButton
            id={detail!.id}
            fileSha256={detail!.file_sha256}
            clientWallet={detail!.client_wallet}
            reviewToken={token}
            reviewedHash={localHash || ""}
            consent={consent}
            onSuccess={(sig) => setApprovedSig(sig)}
          />}
        </div>
      )}
    </main>
  );
}

export default function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex-1 flex items-center justify-center p-6 text-neutral-500">
          <p className="text-sm">Memuat informasi permintaan karya...</p>
        </main>
      }
    >
      <ReviewContent params={params} />
    </Suspense>
  );
}
