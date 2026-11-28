# 🧠 Mental Model: Proyek Sepakat

> **Hackathon:** Dev3pack Global, 27–29 Nov 2026  
> **Tagline:** Buktikan versi file yang disetujui freelancer ↔ klien, via Solana Memo on-chain.

---

## 1. Inti Masalah yang Dipecahkan

Freelancer kirim `logo-final.png`, `logo-final-v2.png`, klien bilang "oke" via chat — tapi **versi mana yang disetujui?**

Sepakat menjawab: *"Wallet X menandatangani transaksi yang mengikat **hash SHA-256 dari file spesifik** ini."*

---

## 2. Tech Stack Sekilas

| Layer | Teknologi | Peran |
|---|---|---|
| Web + API | Next.js 16 App Router + TypeScript | Semua page & endpoint dalam 1 proyek |
| Styling | Tailwind CSS v4 | UI |
| Auth | Supabase Auth (email/password) | Hanya untuk freelancer |
| Database | Supabase PostgreSQL | 1 tabel `approval_requests` |
| Storage | Supabase Storage (bucket privat `deliverables`) | File karya asli |
| Blockchain | Solana Devnet + Memo Program | Bukti persetujuan on-chain |
| Wallet | `@solana/wallet-adapter-react` + Wallet Standard | Koneksi wallet klien |
| SDK Solana | `@solana/web3.js@1` (legacy, bukan Kit) | Build & kirim transaksi |
| Deploy | Vercel | Hosting |

---

## 3. Peta File Proyek

```
sepakat/src/
├── app/
│   ├── page.tsx                        ← Landing page (pitch + tombol verifikasi cepat)
│   ├── login/page.tsx                  ← Login freelancer (Supabase Auth)
│   ├── new/page.tsx                    ← Form buat permintaan (upload file)
│   ├── review/[id]/page.tsx            ← Halaman klien: lihat file + tandatangan
│   ├── verify/[id]/page.tsx            ← Halaman publik: cek bukti + hash file lokal
│   └── api/
│       ├── requests/route.ts           ← POST (buat) | GET (list milik user)
│       ├── requests/[id]/route.ts      ← GET detail via review token
│       ├── requests/[id]/finalize/     ← POST validasi transaksi → update approved
│       └── proofs/[id]/route.ts        ← GET bukti publik (re-check on-chain)
├── components/
│   ├── solana-provider.tsx             ← Context provider wallet (wraps layout)
│   ├── wallet-button.tsx               ← WalletMultiButton (dynamic, no SSR)
│   └── approve-button.tsx              ← Logika kirim Memo tx + finalize
└── lib/
    ├── hash.ts                         ← sha256File() — Web Crypto di browser
    ├── memo.ts                         ← approvalMemo() + MEMO_PROGRAM_ID
    ├── file-type.ts                    ← Deteksi magic bytes (PNG/JPEG/PDF)
    ├── solana-validator.ts             ← isValidClientWallet() on-curve check
    ├── supabase-browser.ts             ← Supabase client (publishable key)
    ├── supabase-server.ts              ← Supabase admin + requireUser()
    └── verify-approval.ts             ← verifyApproval() — cek RPC Solana
```

---

## 4. Database: 1 Tabel Saja

**`public.approval_requests`** — semua di sini, tidak ada tabel lain.

```
id                  UUID (PK)
owner_id            → auth.users (freelancer)
title               teks 1-120 karakter
client_wallet       Solana pubkey (on-curve)
file_name           nama asli file
file_mime           MIME terdeteksi dari magic bytes
file_size           bytes (maks 3.145.728)
storage_path        "{user_id}/{id}/original" di bucket privat
file_sha256         64-char hex SHA-256 (dihitung server)
review_token_hash   SHA-256 dari token undangan (token asli TIDAK disimpan)
status              "pending" | "approved"
approval_signature  Solana tx signature (isi saat approved)
approval_slot       Slot Solana
chain_block_time    Timestamp blok (perkiraan)
verified_at         Waktu server memverifikasi bukti
created_at
```

> **Penting:** RLS dinonaktifkan untuk tabel ini. Semua akses data lewat **API server** pakai `service_role` key — browser tidak pernah baca/tulis langsung ke tabel.

---

## 5. Alur Utama End-to-End

```mermaid
flowchart TD
    A["Freelancer login\n(/login)"] --> B["Isi form: judul + file + wallet klien\n(/new)"]
    B --> C["POST /api/requests\n• requireUser via Bearer token\n• Deteksi magic bytes\n• SHA-256 di server\n• Upload ke Storage\n• Insert DB status=pending\n• Return: id + reviewToken + fileSha256"]
    C --> D["Tautan review dibuat\n/review/ID#token=TOKEN"]
    D --> E["Klien buka tautan\n(/review/[id])"]
    E --> F["GET /api/requests/[id]\npakai header X-Review-Token\n→ hash token cocok di DB?\n→ return metadata + signedUrl 300s"]
    F --> G["Browser klien unduh file\nlalu sha256File() → bandingkan hash\nJika tidak cocok: BLOKIR"]
    G --> H["Klien centang checkbox\nlalu connect wallet Phantom"]
    H --> I{"Wallet == client_wallet?"}
    I -->|Tidak| H
    I -->|Ya| J["ApproveButton: kirim Memo tx\nsepakat:v1:approve:UUID:HASH\nke Solana Devnet"]
    J --> K["POST /api/requests/[id]/finalize\n{ signature } + X-Review-Token"]
    K --> L["verifyApproval(signature)\n• getParsedTransaction finalized\n• cek signer == client_wallet\n• cek tepat 1 Memo instruction\n• cek isi memo cocok"]
    L -->|pending| M["202 → UI polling ulang"]
    L -->|invalid| N["422 → error ditampilkan"]
    L -->|valid| O["UPDATE status=approved\nSimplan signature, slot, verified_at"]
    O --> P["Halaman verify /verify/[id]\nGET /api/proofs/[id] publik\nTampilkan bukti + link Explorer\nUser bisa upload file → sha256 lokal → match?"]
```

---

## 6. Security Model Penting

| Aspek | Implementasi |
|---|---|
| Auth freelancer | Bearer token Supabase diperiksa `requireUser()` di setiap endpoint yang butuh login |
| Akses klien ke file | `review_token_hash` di DB; token asli hanya dikirim sekali di response 201 |
| Token di URL | `#token=...` = URL fragment, tidak dikirim ke server log otomatis |
| Hash file | Dihitung **server** dari byte asli (bukan percaya hash dari browser) |
| Validasi wallet | On-curve check dengan `PublicKey.isOnCurve()` saat buat permintaan |
| Idempotensi finalize | Jika sudah `approved` dengan signature sama → 200. Signature berbeda → 409 |
| Update berlapis | `WHERE id=X AND status='pending'` mencegah race condition |
| Recovery signature | `sessionStorage` menyimpan signature; tombol "cek ulang" tidak kirim tx baru |

---

## 7. Format Memo On-Chain

```
sepakat:v1:approve:{UUID}:{SHA256-hex}
```

Contoh: `sepakat:v1:approve:550e8400-e29b-41d4-a716-446655440000:a665a45920...`

- `sepakat` → namespace aplikasi
- `v1` → versioning format
- `approve` → tipe aksi
- UUID → ikat permintaan spesifik
- SHA-256 → ikat file spesifik

---

## 8. Status: DB vs UI

| Status | Tempat | Makna |
|---|---|---|
| `pending` | DB | Belum ada bukti valid |
| `approved` | DB | Bukti on-chain tersimpan |
| `checking` | UI | Transaksi dikirim, menunggu finalized Devnet |
| `unavailable` | UI/proof | RPC gagal konfirmasi (bukan berarti gagal) |
| `match` / `mismatch` | UI verify | Hasil hash file yang diupload user |

---

## 9. Komponen Kritis yang Perlu Dipahami

### `approve-button.tsx`
- Cek: `consent` ✓, `hash cocok` ✓, `wallet benar` ✓
- Recovery: cek `sessionStorage` dulu sebelum bikin tx baru
- Flow: kirim tx → dapat signature → `POST /finalize` → polling jika 202

### `verify-approval.ts` (server-only)
- `getParsedTransaction` dengan commitment `finalized`
- 4 pemeriksaan: tx tidak null, tx tidak error, signer cocok, memo tepat 1 dan isinya cocok
- Return union type: `pending | unavailable | invalid | valid`

### `supabase-server.ts`
- `requireUser(request)` → validasi Bearer token lewat `auth.getUser()`
- Semua endpoint pakai `supabaseAdmin` (service_role) untuk bypass RLS

---

## 10. Apa yang Belum Ada (Out of Scope MVP)

- Halaman `/dashboard` (list permintaan) — P1, belum tentu selesai
- Registrasi publik — akun demo dibuat manual di Supabase Console
- Revisi file — harus buat permintaan baru dengan ID baru
- Pembayaran/escrow, NFT, multi-signer, komentar/negosiasi
- PDF preview (hanya download, belum inline preview)
- Polling otomatis status transaksi — user klik "cek ulang" manual

---

> **TL;DR Sepakat:** Freelancer upload file → server hash SHA-256 → klien dapat link review → klien cek file (browser hash ulang) → klien tanda tangan Memo Solana → server verifikasi on-chain → status `approved` tersimpan → siapapun bisa verifikasi publik kapan saja.
