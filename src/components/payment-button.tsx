"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Buffer } from "buffer";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { explorerUrl, requireDevnet } from "@/lib/network";
import { Transaction } from "@solana/web3.js";
import { validateWalletMessage, type ApprovalTerms, type PublicAttempt } from "@/lib/payment";
import { formatSol } from "@/lib/money";

type Props = {
  terms: ApprovalTerms;
  initial: PublicAttempt | null;
  token: string;
  confirmed: boolean;
  onSuccess: (signature: string) => void;
};

type Reply = { status: string; signature?: string; unsignedTransaction?: string; attempt?: PublicAttempt | null; message?: string; error?: string };

export function PaymentButton({ terms, initial, token, confirmed, onSuccess }: Props) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [attempt, setAttempt] = useState(initial);
  const [uncertain, setUncertain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const locked = useRef(false);
  const path = "/api/requests/" + terms.id;
  const canSign = confirmed && wallet.publicKey?.toBase58() === terms.client_wallet && !!wallet.signTransaction;

  async function call(route: string, method: string, body?: object) {
    const res = await fetch(path + route, { method, cache: "no-store",
      headers: { "X-Review-Token": token, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined });
    const data: Reply = await res.json();
    if (!res.ok) throw new Error(data.error || "Gagal mengakses pembayaran.");
    if (data.status === "approved" && data.signature) onSuccess(data.signature);
    if ("attempt" in data) setAttempt(data.attempt ?? null);
    if (data.message) setMessage(data.message);
    return data;
  }

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Koneksi terputus. Cek status pembayaran.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function checkPaymentStatus() {
    const current = await call("/attempt", "GET");
    setUncertain(false);
    if (current.status === "approved") return;
    if (current.attempt?.signature) {
      await call("/finalize", "POST", { signature: current.attempt.signature });
    } else {
      setMessage("Sepakat belum mencatat signature pembayaran untuk permintaan ini. Jika saldo sudah berkurang, periksa tanda terima dari riwayat wallet sebelum melakukan pembayaran lain.");
    }
  }

  async function preparePayment() {
    await call("/attempt", "POST");
  }

  async function signAndSubmit() {
    if (!canSign || !wallet.signTransaction || !attempt) return;
    await requireDevnet(connection);
    const current = await call("/attempt", "POST");
    if (current.status === "approved" || current.attempt?.status === "signed") return;
    if (!current.attempt || current.attempt.id !== attempt.id) {
      setMessage("Masa berlaku transaksi berubah. Periksa biaya terbaru sebelum menandatangani.");
      return;
    }
    if (!current.unsignedTransaction) throw new Error("Muat ulang halaman review untuk mengambil transaksi terbaru.");
    const tx = Transaction.from(Buffer.from(current.unsignedTransaction, "base64"));
    const preparedMessage = Transaction.from(Buffer.from(current.unsignedTransaction, "base64")).compileMessage();
    const signed = await wallet.signTransaction(tx);
    const signedMessage = signed.compileMessage();
    let fee = current.attempt.fee_lamports;
    if (!Buffer.from(preparedMessage.serialize()).equals(Buffer.from(signedMessage.serialize()))) {
      validateWalletMessage(preparedMessage, signedMessage);
      const quote = await connection.getFeeForMessage(signedMessage, "confirmed");
      if (quote.value === null) throw new Error("Biaya transaksi belum dapat diperiksa. Siapkan pembayaran kembali.");
      if (quote.value > fee && !window.confirm("Biaya jaringan berubah dari " + formatSol(fee)
        + " menjadi " + formatSol(quote.value) + " SOL Devnet. Kirim dengan biaya ini?")) {
        setMessage("Pembayaran dibatalkan sebelum dikirim.");
        return;
      }
      fee = quote.value;
    }
    const signedTransaction = Buffer.from(signed.serialize()).toString("base64");
    // After a lost HTTP response, check the shared attempt before offering a signature again.
    setUncertain(true);
    const result = await call("/attempt", "PUT", { attemptId: attempt.id, signedTransaction, feeLamports: fee });
    if (result.signature && result.status === "checking") {
      setAttempt({ ...attempt, status: "signed", signature: result.signature, fee_lamports: fee });
      setUncertain(false);
    }
  }

  return (
    <div className="space-y-3 text-sm">
      <p>{attempt ? "Perkiraan biaya jaringan · " + formatSol(attempt.fee_lamports) + " SOL Devnet"
        : "Siapkan transaksi untuk melihat perkiraan biaya jaringan."}</p>
      {attempt?.signature && <a className="block break-all text-xs text-emerald-700 underline"
        target="_blank" rel="noreferrer" href={explorerUrl(attempt.signature)}>Signature · {attempt.signature}</a>}
      {message && <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-900">{message}</p>}
      {!uncertain && attempt?.status !== "signed" && (
        <button type="button" disabled={busy || (!!attempt && !canSign)}
          className="w-full rounded-xl bg-emerald-700 p-3 font-semibold text-white disabled:opacity-40"
          onClick={() => run(attempt ? signAndSubmit : preparePayment)}>
          {attempt ? "Setujui & Bayar" : "Siapkan pembayaran"}
        </button>
      )}
      {wallet.connected && !wallet.signTransaction && <p>Gunakan Phantom dengan dukungan signTransaction.</p>}
      <button type="button" disabled={busy} onClick={() => run(checkPaymentStatus)}
        className="w-full rounded-xl border border-neutral-400 p-2 disabled:opacity-40">
        {busy ? "Memproses…" : "Cek status pembayaran"}
      </button>
      <Link href={"/verify/" + terms.id} className="block text-center text-sm text-emerald-700 underline">
        Lihat bukti atau periksa transfer yang sudah terkirim
      </Link>
    </div>
  );
}
