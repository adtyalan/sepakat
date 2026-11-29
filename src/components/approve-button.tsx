"use client";

import { useState } from "react";
import { Buffer } from "buffer";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { requireDevnet } from "@/lib/network";
import { approvalMemo, MEMO_PROGRAM_ID } from "@/lib/memo";

type ApproveButtonProps = {
  id: string;
  fileSha256: string;
  clientWallet: string;
  reviewToken: string;
  reviewedHash: string;
  consent: boolean;
  onSuccess: (signature: string) => void;
};

/**
 * Komponen tombol persetujuan yang mengirim transaksi Memo di Solana Devnet
 * dan memicu validasi bukti transaksi ke backend Sepakat.
 */
export function ApproveButton({
  id,
  fileSha256,
  clientWallet,
  reviewToken,
  reviewedHash,
  consent,
  onSuccess,
}: ApproveButtonProps) {
  const { connection } = useConnection();
  const wallet = useWallet();

  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSignature, setLastSignature] = useState<string | null>(null);

  const isWalletConnected = Boolean(wallet.publicKey);
  const isCorrectWallet = wallet.publicKey?.toBase58() === clientWallet;
  const isHashVerified = reviewedHash === fileSha256;
  const canApprove =
    isWalletConnected && isCorrectWallet && isHashVerified && consent && !loading && !checking;

  async function checkFinalize(sig: string) {
    const response = await fetch(`/api/requests/${id}/finalize`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Review-Token": reviewToken,
      },
      body: JSON.stringify({ signature: sig }),
    });

    if (response.status === 202 || response.status === 503) {
      return { status: "checking" as const };
    }

    if (!response.ok) {
      const err = await response.json().catch(() => null);
      throw new Error(err?.error || "Pemeriksaan bukti transaksi gagal.");
    }

    const result = await response.json();
    return { status: result.status as "approved" };
  }

  async function handleApprove() {
    setErrorMsg(null);

    if (!consent || !isHashVerified) {
      setErrorMsg("Periksa file dan centang persetujuan terlebih dahulu.");
      return;
    }
    if (!wallet.publicKey || !isCorrectWallet) {
      setErrorMsg("Hubungkan wallet klien yang sesuai dengan permintaan.");
      return;
    }

    setLoading(true);
    const recoveryKey = `sepakat:${id}:signature`;

    try {
      let signature = sessionStorage.getItem(recoveryKey) || lastSignature;

      // Jika belum ada signature di recovery, kirim transaksi baru via wallet
      if (!signature) {
        await requireDevnet(connection);
        const latest = await connection.getLatestBlockhash("confirmed");
        const instruction = new TransactionInstruction({
          programId: new PublicKey(MEMO_PROGRAM_ID),
          keys: [{ pubkey: wallet.publicKey, isSigner: true, isWritable: false }],
          data: Buffer.from(approvalMemo(id, fileSha256), "utf8"),
        });

        const transaction = new Transaction({
          feePayer: wallet.publicKey,
          recentBlockhash: latest.blockhash,
        }).add(instruction);

        signature = await wallet.sendTransaction(transaction, connection, {
          preflightCommitment: "confirmed",
          skipPreflight: false,
        });

        sessionStorage.setItem(recoveryKey, signature);
        setLastSignature(signature);
      }

      // Periksa validasi transaksi di backend
      setChecking(true);
      const finalizeResult = await checkFinalize(signature);

      if (finalizeResult.status === "checking") {
        setErrorMsg("Transaksi telah terkirim! Sedang menunggu konfirmasi finalized di Devnet.");
        return;
      }

      if (finalizeResult.status === "approved") {
        sessionStorage.removeItem(recoveryKey);
        onSuccess(signature);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memproses persetujuan.";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }

  return (
    <div className="space-y-3">
      {errorMsg && (
        <div className="p-3 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-900 rounded-lg">
          {errorMsg}
        </div>
      )}

      {lastSignature && (
        <div className="p-3 bg-neutral-100 dark:bg-neutral-800 rounded-lg text-xs space-y-1">
          <div className="text-neutral-500 font-medium">Signature Transaksi:</div>
          <div className="font-mono break-all text-neutral-800 dark:text-neutral-200">{lastSignature}</div>
          <a
            href={`https://explorer.solana.com/tx/${encodeURIComponent(lastSignature)}?cluster=devnet`}
            target="_blank"
            rel="noreferrer"
            className="text-emerald-600 dark:text-emerald-400 hover:underline inline-block mt-1"
          >
            Periksa di Solana Explorer (Devnet) ↗
          </a>
        </div>
      )}

      <button
        type="button"
        onClick={handleApprove}
        disabled={!canApprove}
        className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-md flex items-center justify-center gap-2"
      >
        {loading || checking ? (
          <>
            <span className="inline-block animate-spin">⏳</span>
            <span>{checking ? "Memvalidasi Transaksi On-Chain..." : "Menandatangani Transaksi..."}</span>
          </>
        ) : (
          "Setujui Versi Ini (Tanda Tangani Memo di Solana)"
        )}
      </button>

      {lastSignature && (
        <button
          type="button"
          disabled={loading || checking}
          onClick={async () => {
            setChecking(true);
            try {
              const result = await checkFinalize(lastSignature);
              if (result.status === "approved") onSuccess(lastSignature);
              else setErrorMsg("Menunggu finalisasi di Devnet.");
            } catch {
              setErrorMsg("Belum dapat memeriksa signature.");
            } finally {
              setChecking(false);
            }
          }}
          className="w-full py-2 text-xs text-neutral-600 dark:text-neutral-400 hover:underline text-center"
        >
          ↻ Cek ulang status signature yang sama
        </button>
      )}
    </div>
  );
}
