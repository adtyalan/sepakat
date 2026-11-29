import { ComputeBudgetProgram, SystemProgram, type ParsedTransactionWithMeta } from "@solana/web3.js";
import { MEMO_PROGRAM_ID } from "./memo.ts";

export type TransferReceipt = {
  kind: "transfer";
  signature: string;
  sender: string;
  recipient: string;
  amountLamports: string;
  feeLamports: string;
  slot: number;
  blockTime: number | null;
};

// A receipt describes the transaction alone. It carries no invoice ID, file hash or approval status.
export function readTransferReceipt(signature: string, tx: ParsedTransactionWithMeta | null):
  TransferReceipt | { status: number; error: string } {
  if (!tx) return { status: 404, error: "Signature belum ditemukan dalam riwayat transaksi finalized di Solana Devnet." };
  if (tx.transaction.signatures[0] !== signature || !tx.meta) {
    return { status: 503, error: "RPC belum menyediakan rincian transaksi yang dapat diperiksa." };
  }
  if (tx.meta.err !== null) {
    return { status: 422, error: "Transaksi gagal di Devnet. Biaya jaringan tetap dapat dikenakan." };
  }

  const { accountKeys, instructions } = tx.transaction.message;
  const operations = instructions.filter(ix =>
    !ix.programId.equals(ComputeBudgetProgram.programId) && ix.programId.toBase58() !== MEMO_PROGRAM_ID
  );
  const transfer = operations[0];
  const unsupported = { status: 422, error: "Pemeriksa ini mendukung satu transfer SOL native. Lihat rincian transaksi di Explorer." };
  if (operations.length !== 1 || tx.meta.innerInstructions?.some(group => group.instructions.length)
    || !transfer.programId.equals(SystemProgram.programId) || !("parsed" in transfer)
    || transfer.parsed?.type !== "transfer") return unsupported;

  const info = transfer.parsed.info;
  if (!info || !Number.isSafeInteger(info.lamports) || info.lamports <= 0 || info.source === info.destination
    || !accountKeys.some(key => key.signer && key.pubkey.toBase58() === info.source)
    || !accountKeys.some(key => key.pubkey.toBase58() === info.destination)) return unsupported;
  if (!Number.isSafeInteger(tx.meta.fee) || tx.meta.fee < 0) {
    return { status: 503, error: "RPC belum menyediakan biaya transaksi yang dapat diperiksa." };
  }

  return {
    kind: "transfer", signature, sender: info.source, recipient: info.destination,
    amountLamports: String(info.lamports), feeLamports: String(tx.meta.fee),
    slot: tx.slot, blockTime: tx.blockTime ?? null,
  };
}
