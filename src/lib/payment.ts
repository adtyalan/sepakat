import { Buffer } from "buffer";
import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { approvalMemo, MEMO_PROGRAM_ID } from "./memo.ts";
import { MAX_LAMPORTS } from "./money.ts";

export type ApprovalTerms = {
  id: string;
  client_wallet: string;
  file_sha256: string;
  protocol_version: 1 | 2;
  recipient_wallet: string | null;
  amount_lamports: string | null;
  payment_asset: string | null;
  payment_network: string | null;
};

export type PaymentTerms = ApprovalTerms & { amount_lamports: string; recipient_wallet: string };

export function hasPaymentTerms(terms: ApprovalTerms): terms is PaymentTerms {
  return terms.protocol_version === 2 && terms.payment_network === "devnet" && terms.payment_asset === "SOL"
    && Boolean(terms.recipient_wallet) && terms.recipient_wallet !== terms.client_wallet
    && typeof terms.amount_lamports === "string" && /^[1-9]\d{0,15}$/.test(terms.amount_lamports)
    && BigInt(terms.amount_lamports) <= MAX_LAMPORTS;
}

/** Both ends reconstruct this exact message from the frozen invoice. */
export function paymentTransaction(terms: ApprovalTerms, blockhash: string) {
  if (!hasPaymentTerms(terms)) throw new Error("Ketentuan pembayaran tidak valid.");
  const payer = new PublicKey(terms.client_wallet);
  return new Transaction({ feePayer: payer, recentBlockhash: blockhash }).add(
    new TransactionInstruction({
      programId: new PublicKey(MEMO_PROGRAM_ID),
      keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
      data: Buffer.from(approvalMemo(terms.id, terms.file_sha256, 2), "utf8"),
    }),
    SystemProgram.transfer({
      fromPubkey: payer, toPubkey: new PublicKey(terms.recipient_wallet),
      lamports: BigInt(terms.amount_lamports),
    }),
  );
}

export type PublicAttempt = {
  id: string;
  status: "prepared" | "signed";
  blockhash: string;
  fee_lamports: number;
  signature: string | null;
};
