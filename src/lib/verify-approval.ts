import "server-only";
import { Connection } from "@solana/web3.js";
import { approvalMemo, MEMO_PROGRAM_ID } from "@/lib/memo";

type ExpectedApproval = {
  id: string;
  file_sha256: string;
  client_wallet: string;
};

/**
 * Memvalidasi bukti transaksi on-chain pada cluster Solana Devnet.
 * Memeriksa status finalized, keberadaan signer wallet klien, dan kesesuaian memo.
 */
export async function verifyApproval(
  signature: string,
  expected: ExpectedApproval,
  connection = new Connection(process.env.SOLANA_RPC_URL!, "finalized")
) {
  const transaction = await connection.getParsedTransaction(signature, {
    commitment: "finalized",
    maxSupportedTransactionVersion: 0,
  });

  if (!transaction) return { kind: "pending" as const };
  if (!transaction.meta) return { kind: "unavailable" as const };
  if (transaction.meta.err !== null) {
    return { kind: "invalid" as const, reason: "TRANSACTION_FAILED" };
  }

  const correctSigner = transaction.transaction.message.accountKeys.some(
    (key) => key.signer && key.pubkey.toBase58() === expected.client_wallet
  );
  if (!correctSigner) {
    return { kind: "invalid" as const, reason: "WRONG_SIGNER" };
  }

  const memos = transaction.transaction.message.instructions.filter(
    (instruction) => instruction.programId.toBase58() === MEMO_PROGRAM_ID
  );
  if (memos.length !== 1) {
    return { kind: "invalid" as const, reason: "EXPECTED_ONE_MEMO" };
  }

  const memo = memos[0];
  if (!("parsed" in memo) || typeof memo.parsed !== "string") {
    return { kind: "unavailable" as const };
  }
  if (memo.parsed !== approvalMemo(expected.id, expected.file_sha256)) {
    return { kind: "invalid" as const, reason: "WRONG_MEMO" };
  }

  return {
    kind: "valid" as const,
    signature,
    slot: transaction.slot,
    blockTime: transaction.blockTime ?? null,
  };
}
