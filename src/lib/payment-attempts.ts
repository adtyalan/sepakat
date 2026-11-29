import "server-only";
import { createHash, createPublicKey, verify } from "node:crypto";
import bs58 from "bs58";
import { Message, PublicKey, type Connection } from "@solana/web3.js";
import { supabaseAdmin } from "./supabase-server.ts";
import { ApiError, type ReviewRecord } from "./review-server.ts";
import { paymentTransaction, validateWalletMessage, type PublicAttempt } from "./payment.ts";
import { requireDevnet } from "./network.ts";
import { pendingPaymentAction } from "./payment-recovery.ts";
import { serverConnection, verifyApproval } from "./verify-approval.ts";

type Attempt = PublicAttempt & {
  first_slot: number;
  last_valid_block_height: number;
  message_hash: string;
  signed_transaction: string | null;
};

const attemptChanged = () => new ApiError(409, "Status pembayaran berubah. Cek kembali permintaan ini.");

export async function activeAttempt(id: string): Promise<Attempt | null> {
  const { data, error } = await supabaseAdmin.from("payment_attempts").select("*")
    .eq("request_id", id).in("status", ["prepared", "signed"]).maybeSingle<Attempt>();
  if (error) throw error;
  return data;
}

export function publicAttempt(attempt: Attempt | null): PublicAttempt | null {
  if (!attempt) return null;
  const { id, status, blockhash, fee_lamports, signature } = attempt;
  return { id, status, blockhash, fee_lamports, signature };
}

async function retire(attempt: Attempt, status: "failed" | "expired") {
  const { data, error } = await supabaseAdmin.from("payment_attempts")
    .update({ status, signed_transaction: null }).eq("id", attempt.id)
    .eq("status", attempt.status).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw attemptChanged();
}

export async function prepareAttempt(record: ReviewRecord) {
  const existing = await activeAttempt(record.id);
  if (existing?.status === "signed") return existing;
  const rpc = serverConnection();
  await requireDevnet(rpc);
  if (existing) {
    if (await rpc.getBlockHeight("finalized") <= existing.last_valid_block_height) return existing;
    await retire(existing, "expired");
  }
  const { context, value } = await rpc.getLatestBlockhashAndContext("finalized");
  const tx = paymentTransaction(record, value.blockhash);
  const fee = (await rpc.getFeeForMessage(tx.compileMessage(), "confirmed")).value;
  if (fee === null) throw new ApiError(503, "RPC belum dapat memperkirakan biaya. Coba lagi.");
  const balance = await rpc.getBalance(tx.feePayer!, "confirmed");
  if (BigInt(balance) < BigInt(record.amount_lamports!) + BigInt(fee)) {
    throw new ApiError(422, "Saldo wallet klien belum cukup untuk tagihan dan biaya jaringan Devnet.");
  }
  const { data, error } = await supabaseAdmin.rpc("prepare_payment_attempt", {
    p_request: record.id, p_blockhash: value.blockhash, p_first_slot: context.slot,
    p_last_height: value.lastValidBlockHeight, p_fee: fee,
    p_digest: createHash("sha256").update(tx.serializeMessage()).digest("hex"),
  }).maybeSingle<Attempt>();
  if (error) throw error;
  if (!data) throw attemptChanged();
  return data;
}

export async function saveSignedAttempt(record: ReviewRecord, attemptId: unknown, encoded: unknown, acceptedFee?: unknown, rpc = serverConnection()) {
  if (typeof encoded !== "string" || encoded.length === 0 || encoded.length > 1644) {
    throw new ApiError(400, "Transaksi bertanda tangan tidak valid.");
  }
  const attempt = await activeAttempt(record.id);
  if (!attempt || attempt.id !== attemptId) throw attemptChanged();
  // Solana wire format for this invoice: one signature, 64 signature bytes, then the signed message.
  const raw = Buffer.from(encoded, "base64");
  if (raw.toString("base64") !== encoded || raw[0] !== 1 || raw.length <= 65) {
    throw new ApiError(422, "Format transaksi wallet tidak valid. Transaksi belum dikirim.");
  }
  const message = raw.subarray(65);
  const signatureBytes = raw.subarray(1, 65);
  // RFC 8410 SubjectPublicKeyInfo header for a raw Ed25519 public key.
  const payerKey = createPublicKey({ format: "der", type: "spki", key: Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"), new PublicKey(record.client_wallet).toBytes(),
  ]) });
  if (!verify(null, message, payerKey, signatureBytes)) {
    throw new ApiError(422, "Tanda tangan wallet klien tidak valid. Transaksi belum dikirim.");
  }
  const signature = bs58.encode(signatureBytes);
  if (attempt.status === "signed") {
    if (signature !== attempt.signature) throw attemptChanged();
    return attempt;
  }
  let fee = attempt.fee_lamports;
  if (createHash("sha256").update(message).digest("hex") !== attempt.message_hash) {
    const expected = paymentTransaction(record, attempt.blockhash).compileMessage();
    if (createHash("sha256").update(expected.serialize()).digest("hex") !== attempt.message_hash) throw attemptChanged();
    let actual: Message;
    try {
      actual = Message.from(message);
      if (!message.equals(actual.serialize())) throw new Error("Format pesan tidak valid.");
      validateWalletMessage(expected, actual);
    } catch (error) {
      throw new ApiError(422, "Isi transaksi berbeda. " + (error instanceof Error ? error.message : ""));
    }
    await requireDevnet(rpc);
    const { value } = await rpc.getFeeForMessage(actual, "confirmed");
    if (value === null || value !== acceptedFee) throw new ApiError(409, "Biaya berubah. Periksa kembali biaya sebelum mengirim.");
    fee = value;
  }
  const { data, error } = await supabaseAdmin.from("payment_attempts")
    .update({ status: "signed", signature, signed_transaction: encoded, fee_lamports: fee })
    .eq("id", attempt.id).eq("status", "prepared").select("*").maybeSingle<Attempt>();
  if (error) throw error;
  if (data) return data;
  const current = await activeAttempt(record.id);
  if (current?.id === attempt.id && current.signature === signature) return current;
  throw attemptChanged();
}

export async function reconcilePayment(record: ReviewRecord, attempt: Attempt, rpc: Connection = serverConnection()) {
  const { signature, signed_transaction } = attempt;
  if (!signature || !signed_transaction || attempt.status !== "signed") throw attemptChanged();
  const proof = await verifyApproval(signature, record, rpc);
  if (proof.kind === "unavailable") throw new ApiError(503, "RPC belum dapat memeriksa transaksi tersimpan.");
  if (proof.kind === "invalid") {
    if (proof.reason === "TRANSACTION_FAILED") await retire(attempt, "failed");
    throw new ApiError(422, "Bukti transaksi tidak valid: " + proof.reason);
  }
  if (proof.kind === "valid") {
    const { data, error } = await supabaseAdmin.rpc("settle_payment_attempt", {
      p_request: record.id, p_attempt: attempt.id, p_signature: signature, p_slot: proof.slot,
      p_block_time: proof.blockTime === null ? null : new Date(proof.blockTime * 1000).toISOString(),
    });
    if (error) throw error;
    if (!data) throw attemptChanged();
    return { status: "approved" as const, paymentStatus: "paid", signature };
  }

  const action = await pendingPaymentAction(rpc, signature, record.client_wallet,
    attempt.first_slot, attempt.last_valid_block_height);
  if (action === "failed" || action === "expired") {
    await retire(attempt, action);
    throw new ApiError(action === "failed" ? 422 : 409, action === "failed"
      ? "Transaksi gagal di Devnet. Periksa saldo dan biaya sebelum mencoba lagi."
      : "Transaksi lama kedaluwarsa. Periksa rincian sebelum menyiapkan pembayaran baru.");
  }
  if (action === "rebroadcast") {
    // The signed bytes are durable before the first network send. An RPC timeout
    // leaves this same signature available to any authorized reviewer.
    await rpc.sendRawTransaction(Buffer.from(signed_transaction, "base64"), {
      skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 2,
    });
  }
  return { status: "checking" as const, signature, message: "Menunggu finalisasi transaksi tersimpan di Devnet." };
}
