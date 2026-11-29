import "server-only";
import { ComputeBudgetProgram, Connection, SystemProgram, type ParsedTransactionWithMeta } from "@solana/web3.js";
import bs58 from "bs58";
import { approvalMemo, MEMO_PROGRAM_ID } from "./memo.ts";
import { DEVNET_RPC, getFinalizedDevnetTransaction } from "./network.ts";
import { budgetSetting, hasPaymentTerms, type ApprovalTerms } from "./payment.ts";
import { isSignature } from "./signature.ts";

export function serverConnection() {
  return new Connection(process.env.SOLANA_RPC_URL || DEVNET_RPC, "finalized");
}

function invalid(reason: string) {
  return { kind: "invalid" as const, reason };
}

export function inspectApproval(signature: string, expected: ApprovalTerms, tx: ParsedTransactionWithMeta) {
  if (!tx.meta) return { kind: "unavailable" as const };
  if (tx.transaction.signatures[0] !== signature) return invalid("WRONG_SIGNATURE");
  if (tx.meta.err !== null) return invalid("TRANSACTION_FAILED");

  const { accountKeys, instructions } = tx.transaction.message;
  if (!accountKeys.some(key => key.signer && key.pubkey.toBase58() === expected.client_wallet)) {
    return invalid("WRONG_SIGNER");
  }
  const memos = instructions.filter(ix => ix.programId.toBase58() === MEMO_PROGRAM_ID);
  if (memos.length !== 1) return invalid("EXPECTED_ONE_MEMO");
  if (!("parsed" in memos[0])) return { kind: "unavailable" as const };
  if (memos[0].parsed !== approvalMemo(expected.id, expected.file_sha256, expected.protocol_version)) {
    return invalid("WRONG_MEMO");
  }

  if (expected.protocol_version !== 1) {
    if (!hasPaymentTerms(expected)) return invalid("INVALID_PAYMENT_TERMS");
    if (accountKeys[0]?.pubkey.toBase58() !== expected.client_wallet
      || accountKeys.filter(key => key.signer).length !== 1) return invalid("WRONG_PAYER");
    const settings = new Set<string>();
    for (const ix of instructions.filter(ix => ix.programId.equals(ComputeBudgetProgram.programId))) {
      let setting;
      if ("parsed" in ix) {
        if (ix.parsed?.type === "setComputeUnitLimit") setting = "limit";
        if (ix.parsed?.type === "setComputeUnitPrice") setting = "price";
      } else if (!ix.accounts.length) {
        setting = budgetSetting(bs58.decode(ix.data));
      }
      if (!setting || settings.has(setting)) return invalid("UNEXPECTED_INSTRUCTIONS");
      settings.add(setting);
    }
    if (instructions.length !== 2 + settings.size || tx.meta.innerInstructions?.some(group => group.instructions.length)) {
      return invalid("UNEXPECTED_INSTRUCTIONS");
    }
    const transfer = instructions.find(ix => ix.programId.equals(SystemProgram.programId));
    if (!transfer || !("parsed" in transfer) || transfer.parsed?.type !== "transfer") {
      return invalid("EXPECTED_NATIVE_TRANSFER");
    }
    const info = transfer.parsed.info;
    if (info?.source !== expected.client_wallet || info?.destination !== expected.recipient_wallet) {
      return invalid("WRONG_TRANSFER_WALLETS");
    }
    if (!Number.isSafeInteger(info.lamports) || String(info.lamports) !== expected.amount_lamports) {
      return invalid("WRONG_AMOUNT");
    }
  }
  return { kind: "valid" as const, signature, slot: tx.slot, blockTime: tx.blockTime ?? null };
}

export async function verifyApproval(signature: string, expected: ApprovalTerms, connection = serverConnection()) {
  if (!isSignature(signature)) return invalid("INVALID_SIGNATURE");
  try {
    const tx = await getFinalizedDevnetTransaction(connection, signature);
    if (!tx) return { kind: "pending" as const };
    return inspectApproval(signature, expected, tx);
  } catch {
    return { kind: "unavailable" as const };
  }
}
