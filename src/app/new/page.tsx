"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { useFreelancerSession } from "@/components/freelancer-session";
import { formatSol, parseSol } from "@/lib/money";
import { isValidClientWallet } from "@/lib/solana-validator";

export default function NewRequestPage() {
  const router = useRouter();

  const session = useFreelancerSession();

  if (session === undefined) {
    return (
      <main className="flex-1 flex items-center justify-center p-6 text-neutral-500">
        <p className="text-sm">Memeriksa status login...</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex-1 flex items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950">
        <div className="max-w-md w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center shadow-sm">
          <h2 className="text-xl font-bold text-neutral-900 dark:text-white mb-2">
            Perlu Login Freelancer
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
            Anda harus masuk menggunakan akun terdaftar sebelum membuat tautan persetujuan karya.
          </p>
          <button
            onClick={() => router.push("/login")}
            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg text-sm transition-colors"
          >
            Masuk ke Akun
          </button>
        </div>
      </main>
    );
  }

  return <RequestForm key={session.user.id} ownerId={session.user.id} />;
}

function RequestForm({ ownerId }: { ownerId: string }) {

  // State form
  const [title, setTitle] = useState("");
  const [clientWallet, setClientWallet] = useState("");
  const [recipientWallet, setRecipientWallet] = useState("");
  const [amountSol, setAmountSol] = useState("");
  const lamports = parseSol(amountSol);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // State aksi & umpan balik
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    id: string;
    reviewToken: string;
    fileSha256: string;
    reviewUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setErrorMsg(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (file.size > 3145728) {
      setErrorMsg("Ukuran file melebihi batas 3 MiB (3.145.728 byte).");
      e.target.value = "";
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedFile) {
      setErrorMsg("Pilih file karya yang ingin diajukan.");
      return;
    }

    if (!isValidClientWallet(clientWallet)) {
      setErrorMsg("Alamat wallet klien tidak valid atau bukan alamat on-curve Solana.");
      return;
    }

    if (!lamports || !isValidClientWallet(recipientWallet) || clientWallet.trim() === recipientWallet.trim()) {
      setErrorMsg("Periksa nominal SOL dan isi wallet penerima yang berbeda dari pembayar.");
      return;
    }
    setLoading(true);

    try {
      const { data: auth, error } = await supabaseBrowser.auth.getSession();
      if (error || !auth.session || auth.session.user.id !== ownerId) {
        throw new Error("Sesi freelancer berubah. Periksa akun sebelum mengirim permintaan.");
      }
      const formData = new FormData();
      formData.set("title", title.trim());
      formData.set("clientWallet", clientWallet.trim());
      formData.set("recipientWallet", recipientWallet.trim());
      formData.set("amountSol", amountSol.trim());
      formData.set("file", selectedFile);

      const response = await fetch("/api/requests", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.session.access_token}`,
        },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Gagal membuat permintaan persetujuan.");
      }

      const reviewUrl = `${window.location.origin}/review/${data.id}#token=${data.reviewToken}`;
      setResult({
        id: data.id,
        reviewToken: data.reviewToken,
        fileSha256: data.fileSha256,
        reviewUrl,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat memproses permintaan.";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }

  async function copyToClipboard() {
    if (!result?.reviewUrl) return;
    try {
      await navigator.clipboard.writeText(result.reviewUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert("Gagal menyalin tautan secara otomatis.");
    }
  }

  function resetForm() {
    setTitle("");
    setRecipientWallet("");
    setAmountSol("");
    setClientWallet("");
    setSelectedFile(null);
    setResult(null);
    setCopied(false);
  }

  return (
    <main className="flex-1 p-6 md:p-12 max-w-2xl mx-auto w-full">
      <div className="mb-6">
        <Link
          href="/"
          className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          ← Kembali ke Beranda
        </Link>
        <h1 className="text-2xl font-bold text-neutral-900 dark:text-white mt-2">
          Buat permintaan Setujui &amp; Bayar
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
          Unggah versi final karya dan tentukan pembayaran dalam SOL Devnet.
        </p>
      </div>

      {result ? (
        <div className="bg-white dark:bg-neutral-900 border border-emerald-300 dark:border-emerald-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-lg">
            <span>✓</span> Tautan Review Berhasil Dibuat!
          </div>

          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Kirimkan tautan review berikut kepada klien. Token pada tautan memberikan izin membuka karya dan menandatangani persetujuan melalui wallet klien.
          </p>

          <div className="p-3 bg-neutral-100 dark:bg-neutral-800/80 rounded-lg break-all font-mono text-xs text-neutral-800 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700">
            {result.reviewUrl}
          </div>

          <div className="flex gap-3">
            <button
              onClick={copyToClipboard}
              className="py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {copied ? "Tersalin ke Clipboard!" : "Salin Tautan Review"}
            </button>
            <a
              href={result.reviewUrl}
              target="_blank"
              rel="noreferrer"
              className="py-2 px-4 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-lg text-sm font-medium transition-colors"
            >
              Buka Halaman Review ↗
            </a>
          </div>

          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs text-neutral-500">
            <div>
              <span className="font-semibold text-neutral-700 dark:text-neutral-300">ID Permintaan:</span> {result.id}
            </div>
            <div className="break-all font-mono">
              <span className="font-semibold font-sans text-neutral-700 dark:text-neutral-300">SHA-256 Server:</span> {result.fileSha256}
            </div>
          </div>

          <button
            onClick={resetForm}
            className="w-full mt-4 py-2 text-center text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
          >
            + Buat Permintaan Baru Lainnya
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-sm space-y-5"
        >
          {errorMsg && (
            <div className="p-3 text-sm text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1">
              Judul Karya / Deliverable <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Logo Vector Brand Acme v1.0"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-transparent text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <p className="text-xs text-neutral-500 mt-1">1–120 karakter untuk deskripsi berkas.</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1">
              Wallet klien / pembayar <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={clientWallet}
              onChange={(e) => setClientWallet(e.target.value)}
              placeholder="Alamat Devnet Solana (Base58, e.g. 7xKX...)"
              className="w-full px-3 py-2 text-sm font-mono border border-neutral-300 dark:border-neutral-700 rounded-lg bg-transparent text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Wallet ini menandatangani transaksi dan membayar biaya jaringan.
            </p>
          </div>

          <label className="block text-sm font-medium">
            Wallet freelancer / penerima
            <input required value={recipientWallet} onChange={e => setRecipientWallet(e.target.value)}
              className="mt-1 w-full rounded-lg border border-neutral-400 bg-transparent p-2 font-mono text-sm" />
          </label>
          <label className="block text-sm font-medium">
            Nominal tagihan (SOL Devnet)
            <input required inputMode="decimal" placeholder="0,1" value={amountSol}
              onChange={e => setAmountSol(e.target.value)}
              className="mt-1 w-full rounded-lg border border-neutral-400 bg-transparent p-2" />
          </label>

          <div>
            <label className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1">
              File Karya <span className="text-red-500">*</span>
            </label>
            <input
              type="file"
              required
              accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
              onChange={handleFileChange}
              className="w-full text-sm text-neutral-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-neutral-100 dark:file:bg-neutral-800 file:text-neutral-700 dark:file:text-neutral-200 hover:file:bg-neutral-200 dark:hover:file:bg-neutral-700 cursor-pointer"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Maksimal 3 MiB (PNG, JPEG, atau PDF). File diunggah byte asli tanpa kompresi.
            </p>
          </div>

          {lamports && recipientWallet && clientWallet && (
            <div className="rounded-lg bg-neutral-100 p-3 text-sm dark:bg-neutral-800 break-all">
              Tagihan <strong>{formatSol(lamports)} SOL Devnet</strong>
              <p>Pembayar · {clientWallet.trim()}</p>
              <p>Penerima · {recipientWallet.trim()}</p>
              <p>Setelah tautan dibuat, perubahan karya atau tagihan memerlukan permintaan baru.</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          >
            {loading ? "Mengunggah & Mengunci Hash..." : "Buat Tautan Persetujuan"}
          </button>
        </form>
      )}
    </main>
  );
}
