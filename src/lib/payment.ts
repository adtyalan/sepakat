import { Buffer } from "buffer";
import { ComputeBudgetProgram, PublicKey, SystemProgram, Transaction, TransactionInstruction, type Message } from "@solana/web3.js";
import bs58 from "bs58";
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

export function budgetSetting(data: Uint8Array) {
  if (data[0] === 2 && data.length === 5) return "limit";
  if (data[0] === 3 && data.length === 9) return "price";
  return null;
}

/** Compare compiled instructions by address, since wallets may reorder the account table. */
export function validateWalletMessage(expected: Message, actual: Message) {
  if (actual.recentBlockhash !== expected.recentBlockhash) throw new Error("Blockhash berubah. Siapkan pembayaran baru.");
  if (actual.header.numRequiredSignatures !== 1 || !actual.accountKeys[0]?.equals(expected.accountKeys[0])) {
    throw new Error("Wallet pembayar berbeda dari tagihan.");
  }
  const settings = new Set<string>();
  let index = 0;
  for (const ix of actual.instructions) {
    const program = actual.accountKeys[ix.programIdIndex];
    if (program?.equals(ComputeBudgetProgram.programId)) {
      const setting = budgetSetting(bs58.decode(ix.data));
      if (!setting || settings.has(setting) || ix.accounts.length) throw new Error("Instruksi biaya wallet tidak didukung.");
      settings.add(setting);
      continue;
    }
    const original = expected.instructions[index++];
    if (!original || !program?.equals(expected.accountKeys[original.programIdIndex])) {
      throw new Error("Instruksi berbeda dari tagihan. Program: " + program?.toBase58());
    }
    if (ix.data !== original.data || ix.accounts.length !== original.accounts.length
      || ix.accounts.some((key, i) => !actual.accountKeys[key]?.equals(expected.accountKeys[original.accounts[i]]))) {
      throw new Error("Memo, nominal, atau tujuan pembayaran berbeda dari tagihan.");
    }
  }
  if (index !== expected.instructions.length) throw new Error("Instruksi tagihan tidak lengkap.");
  const keys = actual.accountKeys.map(key => key.toBase58());
  if (new Set(keys).size !== keys.length || keys.length !== expected.accountKeys.length + Number(settings.size > 0)
    || actual.accountKeys.some((key, i) => {
      const j = expected.accountKeys.findIndex(other => other.equals(key));
      if (j < 0) return !key.equals(ComputeBudgetProgram.programId) || actual.isAccountWritable(i) || actual.isAccountSigner(i);
      return actual.isAccountWritable(i) !== expected.isAccountWritable(j) || actual.isAccountSigner(i) !== expected.isAccountSigner(j);
    })) throw new Error("Hak akses akun transaksi berbeda dari tagihan.");
}
