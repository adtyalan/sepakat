import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ComputeBudgetProgram, Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { paymentTransaction } from "../src/lib/payment.ts";
import { DEVNET_GENESIS_HASH } from "../src/lib/network.ts";

test("server rejects a changed signed message and persists a recoverable signature before broadcast", async t => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SECRET_KEY = "local-test";
  const payer = Keypair.generate();
  const record = { id: "00000000-0000-4000-8000-000000000077", file_sha256: "1".repeat(64),
    client_wallet: payer.publicKey.toBase58(), protocol_version: 2, payment_network: "devnet", payment_asset: "SOL",
    amount_lamports: "1500", recipient_wallet: Keypair.generate().publicKey.toBase58() };
  const blockhash = Keypair.generate().publicKey.toBase58();
  const tx = paymentTransaction(record, blockhash);
  tx.sign(payer);
  const encoded = tx.serialize().toString("base64");
  let stored = { id: "attempt", request_id: record.id, status: "prepared", blockhash,
    first_slot: 12, last_valid_block_height: 50, message_hash: createHash("sha256").update(tx.serializeMessage()).digest("hex") };
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    assert.equal(url.host, "127.0.0.1:54321");
    assert.equal(url.pathname, "/rest/v1/payment_attempts");
    if (options.method === "PATCH") {
      assert.equal(url.searchParams.get("id"), "eq.attempt");
      assert.equal(url.searchParams.get("status"), "eq.prepared");
      stored = { ...stored, ...JSON.parse(options.body) };
    } else {
      assert.equal(url.searchParams.get("request_id"), "eq." + record.id);
    }
    return Response.json([stored]);
  });
  const { saveSignedAttempt, activeAttempt, reconcilePayment, publicAttempt } = await import("../src/lib/payment-attempts.ts");
  const altered = paymentTransaction({ ...record, amount_lamports: "1" }, blockhash);
  altered.sign(payer);
  await assert.rejects(saveSignedAttempt(record, stored.id, altered.serialize().toString("base64")), { status: 422 });
  const unsigned = paymentTransaction(record, blockhash).serialize({ requireAllSignatures: false });
  await assert.rejects(saveSignedAttempt(record, stored.id, unsigned.toString("base64")), { status: 422 });
  const changedRecipient = paymentTransaction({ ...record, recipient_wallet: Keypair.generate().publicKey.toBase58() }, blockhash);
  changedRecipient.sign(payer);
  await assert.rejects(saveSignedAttempt(record, stored.id, changedRecipient.serialize().toString("base64")), /Isi transaksi berbeda/);
  const damagedSignature = Buffer.from(encoded, "base64");
  damagedSignature[1] ^= 1;
  await assert.rejects(saveSignedAttempt(record, stored.id, damagedSignature.toString("base64")), /Tanda tangan wallet klien tidak valid/);
  assert.equal(stored.status, "prepared");

  const signed = await saveSignedAttempt(record, stored.id, encoded);
  assert.equal(signed.signature, bs58.encode(tx.signature));
  assert.equal(publicAttempt(signed).signed_transaction, undefined);
  const broadcasts = [];
  const rpc = { getGenesisHash: async () => DEVNET_GENESIS_HASH, getParsedTransaction: async () => null,
    getEpochInfo: async () => ({ blockHeight: 30, absoluteSlot: 40 }),
    getSignatureStatuses: async () => ({ context: { slot: 41 }, value: [null] }),
    sendRawTransaction: async bytes => {
      assert.equal(stored.signed_transaction, bytes.toString("base64"));
      broadcasts.push(bytes.toString("base64"));
      if (broadcasts.length === 1) throw Error("RPC timeout");
      return signed.signature;
    } };
  await assert.rejects(reconcilePayment(record, signed, rpc), /RPC timeout/);
  const recovered = await activeAttempt(record.id);
  assert.equal((await reconcilePayment(record, recovered, rpc)).status, "checking");
  assert.deepEqual(broadcasts, [encoded, encoded]);
  stored = { ...stored, status: "prepared", signature: null, signed_transaction: null };
  tx.instructions.unshift(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 500 }));
  tx.sign(payer);
  const adjusted = tx.serialize().toString("base64");
  const feeRpc = { getGenesisHash: rpc.getGenesisHash, getFeeForMessage: async () => ({ value: 5200 }) };
  await assert.rejects(saveSignedAttempt(record, stored.id, adjusted, 5000, feeRpc), { status: 409 });
  assert.equal(stored.status, "prepared");
  assert.equal((await saveSignedAttempt(record, stored.id, adjusted, 5200, feeRpc)).fee_lamports, 5200);
});
