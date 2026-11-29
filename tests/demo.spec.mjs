import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { ComputeBudgetProgram, Keypair, SystemInstruction, Transaction } from "@solana/web3.js";
import bs58 from "bs58";
import { paymentTransaction } from "../src/lib/payment.ts";

const id = "00000000-0000-4000-8000-000000000123";
const original = Buffer.from("file karya demo");
const hash = createHash("sha256").update(original).digest("hex");
const file = (name, buffer = original) => ({ name, mimeType: "application/octet-stream", buffer });
const sampleProof = { id, protocolVersion: 2, chainStatus: "valid", paymentStatus: "paid",
  clientWallet: "payer", fileSha256: hash, signature: "fixture", payment: { amountLamports: "100000000", recipientWallet: "recipient" } };

test("the proof UI distinguishes paid, v1 approval, invalid and unavailable from a matching file", async ({ page }) => {
  for (const [fields, expected, status] of [
    [{}, "File cocok dengan versi yang disetujui dan dibayar.", 200],
    [{ protocolVersion: 1, paymentStatus: "not_required", payment: null }, "Persetujuan saja (v1)", 200],
    [{ chainStatus: "unavailable", paymentStatus: "unverified" }, "Hash cocok dengan record aplikasi.", 200],
    [{ chainStatus: "invalid", paymentStatus: "unverified", reason: "WRONG_MEMO" }, "Bukti tidak valid · WRONG_MEMO", 422],
  ]) {
    await page.route("**/api/proofs/*", route => route.fulfill({ status, json: { ...sampleProof, ...fields } }));
    await page.goto("/verify/" + id);
    await page.locator('input[type="file"]').setInputFiles(file("logo-asli"));
    await expect(page.getByText(expected, { exact: false }).first()).toBeVisible();
    if (fields.chainStatus || fields.protocolVersion === 1) {
      await expect(page.getByText("File cocok dengan versi yang disetujui dan dibayar.")).toHaveCount(0);
    }
    await page.unroute("**/api/proofs/*");
  }
});

test("an unpublished invoice leads to an independent read-only transfer receipt", async ({ page }) => {
  const signature = bs58.encode(Buffer.alloc(64, 3));
  await page.route("**/api/proofs/" + id, route => route.fulfill({ status: 404, json: { kind: "unpublished" } }));
  await page.route("**/api/proofs/" + signature, route => {
    expect(route.request().method()).toBe("GET");
    return route.fulfill({ json: {
      kind: "transfer", signature, sender: "wallet pengirim", recipient: "wallet penerima",
      amountLamports: "100000000", feeLamports: "79934", slot: 20, blockTime: null,
    } });
  });
  await page.goto("/verify/" + id);
  await page.getByLabel("Signature transaksi Devnet").fill(signature);
  await page.getByRole("button", { name: "Lihat tanda terima transfer" }).click();
  await expect(page).toHaveURL("/verify/" + signature);
  await expect(page.getByRole("heading", { name: "Tanda terima transfer SOL Devnet" })).toBeVisible();
  await expect(page.getByText("0,1 SOL", { exact: true })).toBeVisible();
  await expect(page.getByText("0,000079934 SOL", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Buka transaksi di Solana Explorer" }))
    .toHaveAttribute("href", "https://explorer.solana.com/tx/" + signature + "?cluster=devnet");
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByText("Disetujui & Dibayar")).toHaveCount(0);
});

test("a slow or failed file read cannot pair a new name with a previous hash", async ({ page }) => {
  await page.addInitScript(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === "slow") await new Promise(resolve => { window.releaseSlowRead = resolve; });
      if (this.name === "broken") throw Error("read failed");
      return read.call(this);
    };
  });
  await page.route("**/api/proofs/*", route => route.fulfill({ json: sampleProof }));
  await page.goto("/verify/" + id);
  const input = page.locator('input[type="file"]');
  await input.setInputFiles(file("slow"));
  await page.waitForFunction(() => typeof window.releaseSlowRead === "function");
  await input.setInputFiles(file("revisi", Buffer.from("revisi")));
  await expect(page.getByText("Hash file berbeda dari record aplikasi.")).toBeVisible();
  await page.evaluate(() => window.releaseSlowRead());
  await expect(page.getByText("Berkas yang diperiksa · revisi")).toBeVisible();
  await input.setInputFiles(file("asli"));
  await expect(page.getByText("File cocok dengan versi yang disetujui dan dibayar.")).toBeVisible();
  await input.setInputFiles(file("broken"));
  await expect(page.getByRole("alert").filter({ hasText: "Gagal membaca" })).toBeVisible();
  await expect(page.getByText("File cocok dengan versi yang disetujui dan dibayar.")).toHaveCount(0);
});

test("review signs once and recovers a lost submit response in a fresh tab", async ({ context, page }) => {
  const payer = Keypair.generate();
  const recipient = Keypair.generate().publicKey.toBase58();
  let signs = 0;
  let puts = 0;
  let signature = null;
  let prepared = false;
  const attempt = { id, fee_lamports: 5000, blockhash: Keypair.generate().publicKey.toBase58() };
  const unsigned = paymentTransaction({ id, file_sha256: hash, protocol_version: 2, payment_asset: "SOL",
    payment_network: "devnet", amount_lamports: "100000000", recipient_wallet: recipient,
    client_wallet: payer.publicKey.toBase58() }, attempt.blockhash).serialize({ requireAllSignatures: false });
  const sharedAttempt = () => prepared ? { ...attempt, status: signature ? "signed" : "prepared", signature } : null;

  await context.exposeFunction("signDemoTransaction", bytes => {
    signs++;
    const tx = Transaction.from(Buffer.from(bytes));
    const transfer = SystemInstruction.decodeTransfer(tx.instructions[1]);
    expect(tx.instructions[0].data.toString()).toBe("sepakat:v2:approve_pay:" + id + ":" + hash);
    expect(transfer.fromPubkey.equals(payer.publicKey)).toBeTruthy();
    expect(transfer.toPubkey.toBase58()).toBe(recipient);
    expect(transfer.lamports).toBe(100000000n);
    tx.instructions.unshift(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 500 }));
    tx.sign(payer);
    return Array.from(tx.serialize());
  });
  await context.addInitScript(({ address, bytes }) => {
    const account = { address, publicKey: Uint8Array.from(bytes), chains: ["solana:devnet"], features: ["solana:signTransaction"] };
    const wallet = { version: "1.0.0", name: "Wallet Demo", icon: "data:image/svg+xml,<svg/>",
      chains: account.chains, accounts: [account], features: {
        "standard:events": { version: "1.0.0", on: () => () => {} },
        "standard:connect": { version: "1.0.0", connect: async () => ({ accounts: [account] }) },
        "solana:signTransaction": { version: "1.0.0", supportedTransactionVersions: ["legacy"],
          signTransaction: async ({ transaction }) => [
            { signedTransaction: Uint8Array.from(await window.signDemoTransaction(Array.from(transaction))) },
          ] },
      } };
    localStorage.setItem("walletName", JSON.stringify(wallet.name));
    window.addEventListener("wallet-standard:app-ready", e => e.detail.register(wallet));
  }, { address: payer.publicKey.toBase58(), bytes: Array.from(payer.publicKey.toBytes()) });

  await context.route("**/api/requests/" + id, route => route.fulfill({ json: {
    id, protocol_version: 2, payment_asset: "SOL", payment_network: "devnet", payment_status: "pending",
    amount_lamports: "100000000", recipient_wallet: recipient, client_wallet: payer.publicKey.toBase58(),
    file_name: "karya.pdf", file_mime: "application/pdf", file_size: original.length, file_sha256: hash,
    title: "Logo", status: "pending", signedUrl: "/test-file", attempt: sharedAttempt(),
  } }));
  await context.route("**/test-file", route => route.fulfill({ body: original }));
  await context.route("https://api.devnet.solana.com/**", route => route.fulfill({ json: {
    jsonrpc: "2.0", id: route.request().postDataJSON().id,
    result: route.request().postDataJSON().method === "getFeeForMessage"
      ? { value: 5200, context: { slot: 42 } } : "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
  } }));
  await context.route("**/attempt", async route => {
    if (route.request().method() === "PUT") {
      puts++;
      const tx = Transaction.from(Buffer.from(route.request().postDataJSON().signedTransaction, "base64"));
      expect(tx.instructions[0].programId.equals(ComputeBudgetProgram.programId)).toBe(true);
      expect(route.request().postDataJSON().feeLamports).toBe(5200);
      expect(tx.verifySignatures()).toBe(true);
      signature = bs58.encode(tx.signature);
      return route.abort("connectionreset");
    }
    if (route.request().method() === "POST") prepared = true;
    return route.fulfill({ json: { status: "pending", attempt: sharedAttempt(),
      unsignedTransaction: unsigned.toString("base64") } });
  });
  await context.route("**/finalize", route => {
    expect(route.request().postDataJSON().signature).toBe(signature);
    return route.fulfill({ json: { status: "approved", paymentStatus: "paid", signature } });
  });

  const url = "/review/" + id + "#token=demo";
  await page.goto(url);
  await page.getByRole("button", { name: "Siapkan pembayaran" }).click();
  const pay = page.getByRole("button", { name: "Setujui & Bayar" });
  await expect(pay).toBeDisabled();
  await page.getByRole("checkbox").check();
  await expect(page.getByText(/Perkiraan biaya jaringan · 0,000005/)).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await pay.click();
  await expect.poll(() => puts).toBe(1);
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.getByRole("button", { name: "Setujui & Bayar" })).toHaveCount(0);
  await other.getByRole("button", { name: "Cek status pembayaran" }).click();
  await expect(other.getByText("Disetujui & Dibayar", { exact: false })).toBeVisible();
  expect(signs).toBe(1);
  expect(puts).toBe(1);
});
