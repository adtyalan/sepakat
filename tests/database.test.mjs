import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const read = async path => (await readFile(new URL(path, import.meta.url), "utf8")).replaceAll("\r\n", "\n");
const schema = await read("../supabase/schema.sql");
const migration = await read("../supabase/migrations/002_approve_pay.sql");
const owner = "00000000-0000-4000-8000-000000000001";
const invoice = "00000000-0000-4000-8000-000000000002";
const recipient = "2".repeat(32);
const base = `insert into public.approval_requests
  (id,owner_id,title,client_wallet,file_name,file_mime,file_size,storage_path,file_sha256,review_token_hash`;
const values = `values ('${invoice}','${owner}','Logo','payer','a.png','image/png',8,'original',repeat('a',64),repeat('b',64)`;
const prepare = "select * from prepare_payment_attempt($1,$2,200,300,5000,repeat('a',64))";
const finish = "select settle_payment_attempt($1,$2,$3,301,null) as settled";

async function database(t) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    insert into auth.users values ('${owner}');`);
  return db;
}

test("migration preserves existing v1 approved records and the public cannot execute payment RPCs", async t => {
  const db = await database(t);
  const marker = "alter table public.approval_requests\n  add column protocol_version";
  const baseline = schema.slice(0, schema.indexOf(marker));
  assert.ok(baseline.includes("grant all on table public.approval_requests"));
  assert.equal(schema.slice(schema.indexOf(marker)).trim(), migration.slice(migration.indexOf(marker)).trim());
  await db.exec(baseline + "commit;");
  await db.exec(base + ",status,approval_slot,approval_signature,verified_at) " + values + ",'approved',1,'legacy',now());");
  await db.exec(migration);
  const { rows: [row] } = await db.query("select * from approval_requests");
  assert.equal(row.protocol_version, 1);
  assert.equal(row.approval_signature, "legacy");
  assert.equal(row.payment_status, "not_required");
  assert.equal(row.recipient_wallet, null);
  await db.exec("set role authenticated");
  await assert.rejects(db.query(prepare, [invoice, "hash"]), /permission denied/);
  await assert.rejects(db.query("select * from payment_attempts"), /permission denied/);
});

test("fresh schema enforces frozen terms, single active signature and atomic, idempotent settlement", async t => {
  const db = await database(t);
  await db.exec(schema);
  const columns = ",protocol_version,payment_network,payment_asset,recipient_wallet,amount_lamports,payment_status) ";
  const insert = (wallet, amount) => base + columns + values + `,2,'devnet','SOL','${wallet}',${amount},'pending');`;
  await assert.rejects(db.exec(insert(recipient, 0)), /constraint/);
  await assert.rejects(db.exec(insert("payer", 100)), /constraint/);
  await db.exec(insert(recipient, 100000000));
  await assert.rejects(db.exec("update approval_requests set amount_lamports = 10"), /immutable/);
  await assert.rejects(db.exec("update approval_requests set payment_status = 'paid'"), /constraint/);
  const first = (await db.query(prepare, [invoice, "first"])).rows[0];
  const second = (await db.query(prepare, [invoice, "different"])).rows[0];
  assert.equal(second.id, first.id);
  assert.equal(second.blockhash, "first");
  await db.query("update payment_attempts set status='expired' where id=$1 and status='prepared'", [first.id]);
  const attempt = (await db.query(prepare, [invoice, "newer"])).rows[0];
  assert.notEqual(attempt.id, first.id);
  const save = "update payment_attempts set status='signed',signature=$2,signed_transaction='bytes' where id=$1 and status='prepared' returning id";
  assert.equal((await db.query(save, [first.id, "late"])).rows.length, 0);
  assert.equal((await db.query(save, [attempt.id, "chosen"])).rows.length, 1);
  assert.equal((await db.query(save, [attempt.id, "other"])).rows.length, 0);
  assert.equal((await db.query(prepare, [invoice, "reload"])).rows[0].signature, "chosen");
  assert.equal((await db.query(finish, [invoice, attempt.id, "other"])).rows[0].settled, false);

  // Simulate a DB failure after on-chain success. Both writes must roll back.
  await db.exec(`create function fail_once() returns trigger language plpgsql as $$
    begin raise exception 'db offline'; end $$;
    create trigger fail_invoice before update on approval_requests for each row execute function fail_once();`);
  await assert.rejects(db.query(finish, [invoice, attempt.id, "chosen"]), /db offline/);
  assert.equal((await db.query(prepare, [invoice, "retry"])).rows[0].signed_transaction, "bytes");
  await db.exec("drop trigger fail_invoice on approval_requests");
  for (let retry = 0; retry < 2; retry++) {
    assert.equal((await db.query(finish, [invoice, attempt.id, "chosen"])).rows[0].settled, true);
  }
  assert.equal((await db.query(prepare, [invoice, "extra"])).rows.length, 0);
  assert.deepEqual((await db.query("select status,payment_status,approval_signature from approval_requests")).rows[0],
    { status: "approved", payment_status: "paid", approval_signature: "chosen" });
  assert.deepEqual((await db.query("select status,signed_transaction from payment_attempts where id=$1", [attempt.id])).rows[0],
    { status: "settled", signed_transaction: null });
});
