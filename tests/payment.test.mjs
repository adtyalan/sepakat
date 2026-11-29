import test from "node:test";
import assert from "node:assert/strict";
import { ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, SystemInstruction } from "@solana/web3.js";
import bs58 from "bs58";
import { formatSol, parseSol } from "../src/lib/money.ts";
import { approvalMemo, MEMO_PROGRAM_ID } from "../src/lib/memo.ts";
import { paymentTransaction, validateWalletMessage } from "../src/lib/payment.ts";
import { DEVNET_GENESIS_HASH } from "../src/lib/network.ts";
import { isSignature } from "../src/lib/signature.ts";
import { inspectApproval, verifyApproval } from "../src/lib/verify-approval.ts";
import { pendingPaymentAction } from "../src/lib/payment-recovery.ts";
import { readTransferReceipt } from "../src/lib/transfer-receipt.ts";

const payer = Keypair.generate();
const recipient = Keypair.generate().publicKey.toBase58();
const terms = { id: "00000000-0000-4000-8000-000000000001", file_sha256: "ab".repeat(32),
  client_wallet: payer.publicKey.toBase58(), recipient_wallet: recipient, amount_lamports: "100000000",
  protocol_version: 2, payment_asset: "SOL", payment_network: "devnet" };
const blockhash = Keypair.generate().publicKey.toBase58();
const tx = paymentTransaction(terms, blockhash);
tx.sign(payer);
const signature = bs58.encode(tx.signature);
const memo = { programId: new PublicKey(MEMO_PROGRAM_ID), parsed: tx.instructions[0].data.toString() };
const decoded = SystemInstruction.decodeTransfer(tx.instructions[1]);
const transfer = { programId: SystemProgram.programId, parsed: { type: "transfer", info: {
  source: decoded.fromPubkey.toBase58(), destination: decoded.toPubkey.toBase58(), lamports: Number(decoded.lamports),
} } };
function parsed(instructions = [memo, transfer]) {
  return { slot: 20, blockTime: null, meta: { err: null, innerInstructions: [] },
    transaction: { signatures: [signature], message: { accountKeys: [{ signer: true, pubkey: payer.publicKey }], instructions } } };
}
const inspect = (ix, expected = terms) => inspectApproval(signature, expected, parsed(ix)).kind;

test("wallet fee adjustments preserve the blockhash, account permissions and invoice instructions", () => {
  const expected = tx.compileMessage();
  const adjusted = paymentTransaction(terms, blockhash);
  const limit = ComputeBudgetProgram.setComputeUnitLimit({ units: 100000 });
  adjusted.instructions.unshift(limit);
  assert.doesNotThrow(() => validateWalletMessage(expected, adjusted.compileMessage()));
  adjusted.instructions.push(limit);
  assert.throws(() => validateWalletMessage(expected, adjusted.compileMessage()), /biaya/);
  adjusted.instructions.pop();
  adjusted.instructions.push(tx.instructions[1]);
  assert.throws(() => validateWalletMessage(expected, adjusted.compileMessage()), /Instruksi berbeda/);
  adjusted.instructions.pop();
  adjusted.recentBlockhash = Keypair.generate().publicKey.toBase58();
  assert.throws(() => validateWalletMessage(expected, adjusted.compileMessage()), /Blockhash/);
});

test("a finalized invoice with wallet fee instructions still proves the exact memo and transfer", () => {
  const price = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 500 });
  const fee = { programId: price.programId, data: bs58.encode(price.data), accounts: [] };
  assert.equal(inspect([fee, memo, transfer]), "valid");
  assert.equal(inspect([fee, fee, memo, transfer]), "invalid");
  assert.equal(inspect([fee, memo, transfer, transfer]), "invalid");
});

test("a wallet transfer with priority fees yields a receipt without approving an invoice", () => {
  const budget = { programId: ComputeBudgetProgram.programId };
  const plain = parsed([budget, budget, transfer]);
  plain.meta.fee = 79934;
  plain.transaction.message.accountKeys.push({ pubkey: new PublicKey(recipient), signer: false });
  assert.deepEqual(readTransferReceipt(signature, plain), {
    kind: "transfer", signature, sender: terms.client_wallet, recipient, amountLamports: "100000000",
    feeLamports: "79934", slot: plain.slot, blockTime: null,
  });
  assert.equal(inspectApproval(signature, terms, plain).kind, "invalid");
});

test("missing, failed and unsupported transactions have no transfer receipt", () => {
  assert.equal(readTransferReceipt(signature, null).status, 404);
  const tx = parsed([transfer]);
  tx.meta.err = { InstructionError: [0, "Custom"] };
  assert.equal(readTransferReceipt(signature, tx).status, 422);
  tx.meta = null;
  assert.equal(readTransferReceipt(signature, tx).status, 503);
  assert.equal(readTransferReceipt("other", parsed()).status, 503);
  for (const ix of [[memo], [transfer, transfer], [{ ...transfer, programId: payer.publicKey }]]) {
    const unsupported = parsed(ix);
    unsupported.meta.fee = 5000;
    unsupported.transaction.message.accountKeys.push({ pubkey: new PublicKey(recipient), signer: false });
    assert.equal(readTransferReceipt(signature, unsupported).status, 422);
  }
});

test("SOL is converted to exact integer units, including Indonesian input", () => {
  for (const [value, want] of [["0.1","100000000"],["0,1","100000000"],["0.000000001","1"],
    ["9007199.254740991","9007199254740991"]]) {
    assert.equal(parseSol(value), want);
    assert.equal(parseSol(formatSol(want)), want);
  }
  for (const value of ["0","-0.1","-1","+1","1e-9","0.0000000001","0,1.1","9007199.254740992",null,0.1]) {
    assert.equal(parseSol(value), null);
  }
});

test("the client's signed message contains one bound memo and the exact native SOL transfer", () => {
  assert.equal(tx.verifySignatures(), true);
  assert.equal(tx.instructions.length, 2);
  assert.equal(memo.parsed, "sepakat:v2:approve_pay:" + terms.id + ":" + terms.file_sha256);
  assert.equal(tx.feePayer.toBase58(), terms.client_wallet);
  assert.equal(inspect([memo, transfer]), "valid");
});

for (const [name, instructions] of [
  ["missing transfer", [memo]], ["missing memo", [transfer]], ["duplicate transfer", [memo, transfer, transfer]],
  ["other program", [memo, { ...transfer, programId: payer.publicKey }]],
  ["unsupported transfer type", [memo, { ...transfer, parsed: { ...transfer.parsed, type: "transferWithSeed" } }]],
  ["wrong memo", [{ ...memo, parsed: memo.parsed + "0" }, transfer]],
  ["v1 memo", [{ ...memo, parsed: approvalMemo(terms.id, terms.file_sha256) }, transfer]],
  ...Object.entries({ under: { lamports: 99999999 }, over: { lamports: 100000001 },
    payer: { source: recipient }, recipient: { destination: terms.client_wallet } })
    .map(([name, change]) => [name, [memo, { ...transfer, parsed: { type: "transfer", info: { ...transfer.parsed.info, ...change } } }]]),
]) {
  test("rejects " + name, () => assert.equal(inspect(instructions), "invalid"));
}

test("wrong signer, failed transaction, different signature, asset and network cannot settle", () => {
  const failed = parsed();
  failed.meta.err = {};
  assert.equal(inspectApproval(signature, terms, failed).kind, "invalid");
  const unsigned = parsed();
  unsigned.transaction.message.accountKeys[0].signer = false;
  assert.equal(inspectApproval(signature, terms, unsigned).kind, "invalid");
  assert.equal(inspectApproval("other", terms, parsed()).kind, "invalid");
  for (const change of [{ payment_asset: "USDC" }, { payment_network: "mainnet-beta" }]) {
    assert.equal(inspect([memo, transfer], { ...terms, ...change }), "invalid");
  }
});

test("v1 approval remains valid with only a v1 memo", () => {
  const legacy = { ...terms, protocol_version: 1, amount_lamports: null, payment_asset: null, payment_network: null, recipient_wallet: null };
  assert.equal(inspect([{ ...memo, parsed: approvalMemo(terms.id, terms.file_sha256) }], legacy), "valid");
  assert.equal(inspect([memo], legacy), "invalid");
});

test("verifier checks decoded signature, Devnet genesis and finalized RPC commitment", async () => {
  assert.ok(isSignature(signature));
  for (const input of ["!", "O".repeat(88), "1".repeat(65), null]) assert.equal(isSignature(input), false);
  const rpc = { getGenesisHash: async () => DEVNET_GENESIS_HASH, getParsedTransaction: async (sig, opts) => {
    assert.equal(sig, signature);
    assert.equal(opts.commitment, "finalized");
    return parsed();
  } };
  assert.equal((await verifyApproval(signature, terms, rpc)).kind, "valid");
  assert.equal((await verifyApproval(signature, terms, { ...rpc, getParsedTransaction: async () => null })).kind, "pending");
  assert.equal((await verifyApproval(signature, terms, { ...rpc, getGenesisHash: async () => "mainnet" })).kind, "unavailable");
  assert.equal((await verifyApproval(signature, terms, { ...rpc, getParsedTransaction: async () => { throw Error(); } })).kind, "unavailable");
});

const rpcHistory = {
  getEpochInfo: async () => ({ blockHeight: 1000, absoluteSlot: 1200 }),
  getSignatureStatuses: async (_signatures, options) => {
    assert.equal(options.searchTransactionHistory, true);
    return { context: { slot: 1202 }, value: [null] };
  },
  getFirstAvailableBlock: async () => 1,
  getSignaturesForAddress: async () => [{ slot: 200, signature: "old-funding" }],
};
const recover = (lastHeight, overrides = {}) =>
  pendingPaymentAction({ ...rpcHistory, ...overrides }, signature, terms.client_wallet, 800, lastHeight);
test("timeout only permits rebroadcast of the current attempt during its lifetime", async () => {
  assert.equal(await recover(1001), "rebroadcast");
  assert.equal(await recover(999), "wait");
});
test("requires rooted expiry and payer history coverage before releasing an uncertain payment", async () => {
  assert.equal(await recover(900), "expired");
  assert.equal(await recover(900, { getFirstAvailableBlock: async () => 801 }), "wait");
  assert.equal(await recover(900, { getSignaturesForAddress: async () => [] }), "wait");
  assert.equal(await recover(900, { getSignaturesForAddress: async () => [{ slot: 850, signature }] }), "wait");
});
test("confirmed success, undecided failure and finalized failure have distinct recovery outcomes", async () => {
  for (const [status, expected] of [
    [{ confirmationStatus: "finalized", err: null }, "wait"],
    [{ confirmationStatus: "confirmed", err: {} }, "wait"],
    [{ confirmationStatus: "finalized", err: {} }, "failed"],
  ]) {
    assert.equal(await recover(900, { getSignatureStatuses: async () => ({ value: [status] }) }), expected);
  }
});
