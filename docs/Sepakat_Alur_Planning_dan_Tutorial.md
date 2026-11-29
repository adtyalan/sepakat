# Sepakat — Alur, Planning Pengerjaan, dan Tutorial MVP

**Versi:** 1.0 · **Disusun:** 27 November 2026 · **Bahasa:** Indonesia  
**Konteks:** proyek web tim untuk Dev3pack Global Hackathon, 27–29 November 2026.  
**Target:** prototipe yang mendemonstrasikan persetujuan satu versi karya dan pemeriksaan kecocokan file melalui Solana Devnet.

> **Pitch:** Sepakat membantu freelancer dan klien membuktikan versi karya yang telah disetujui melalui catatan persetujuan yang dapat diverifikasi di Solana.

Dokumen ini berisi rancangan produk, jadwal kerja, kontrak API, dan tutorial implementasi. Contoh kode inti disertakan; halaman UI dan beberapa handler dijelaskan sebagai langkah implementasi. Ini merupakan panduan membangun MVP, bukan pernyataan bahwa aplikasi sudah dibangun atau sudah diuji dengan wallet sungguhan.

> **Implementasi saat ini.** Contoh teknis dalam rencana awal ini menjelaskan persetujuan v1. Untuk memasang versi Setujui & Bayar (v2), gunakan [tutorial setup demo](SETUP-DEMO.md). Bab 8.2 di bawah sudah mengikuti alur v2.

## Daftar isi

1. [Konsep dan batas MVP](#1-konsep-dan-batas-mvp)
2. [Alur pengguna dan sistem](#2-alur-pengguna-dan-sistem)
3. [Arsitektur dan teknologi](#3-arsitektur-dan-teknologi)
4. [Planning tiga hari](#4-planning-tiga-hari)
5. [Pembagian tugas tim](#5-pembagian-tugas-tim)
6. [Tutorial implementasi](#6-tutorial-implementasi)
7. [Pengujian dan troubleshooting](#7-pengujian-dan-troubleshooting)
8. [Deployment dan demo](#8-deployment-dan-demo)
9. [Checklist selesai](#9-checklist-selesai)
10. [Referensi resmi](#10-referensi-resmi)

## 1. Konsep dan batas MVP

### 1.1 Masalah yang diselesaikan

Dalam pekerjaan freelance, file sering dikirim melalui chat dengan nama seperti `logo-final.png`, `logo-final-revisi.png`, dan `logo-final-beneran.png`. Ketika klien mengatakan “oke”, kedua pihak bisa mengingat versi yang berbeda.

Sepakat menghubungkan persetujuan dengan **isi file tertentu**, alamat wallet pemberi persetujuan, dan transaksi yang dapat diperiksa kembali.

Contoh:

1. Freelancer mengunggah `logo-v3.png` dan mengisi wallet klien.
2. Klien membuka tautan review dan memeriksa file tersebut.
3. Klien menyetujui melalui wallet.
4. Sepakat mencatat ID permintaan dan hash file dalam transaksi Memo di Solana.
5. Ketika file diperiksa kembali, Sepakat membandingkan hash file itu dengan hash yang disetujui.

**Nilai utama produk:** jawaban yang jelas untuk pertanyaan, “File yang mana yang kamu setujui?”

### 1.2 Fitur wajib dan batas pengerjaan

| Fitur | Perilaku MVP | Selesai jika |
|---|---|---|
| Membuat permintaan | Judul, satu file, satu alamat wallet klien | Tautan review berhasil dibuat |
| Meninjau karya | Melihat informasi file dan membuka file asli | Klien dapat memeriksa file sebelum menyetujui |
| Persetujuan wallet | Wallet klien menandatangani transaksi Memo | Backend memvalidasi transaksi finalized |
| Bukti persetujuan | Menampilkan hash, wallet, signature, dan tautan Explorer | Bukti dapat diperiksa tanpa login freelancer |
| Verifikasi file | Menghitung hash file pilihan pengguna secara lokal | File asli cocok; file berbeda tidak cocok |

Keputusan implementasi dalam panduan ini:

- Satu permintaan hanya memiliki satu file dan satu wallet klien.
- File yang sudah diajukan tidak ditimpa. Revisi menjadi permintaan baru dengan ID baru.
- Mulai dari PNG/JPEG; tambahkan PDF setelah alur utama berjalan.
- Ukuran file maksimal **3 MiB = 3.145.728 byte** sebagai batas aplikasi untuk demo.
- Freelancer masuk dengan akun Supabase Auth. Untuk demo, buat akun tim terlebih dahulu; halaman registrasi publik belum perlu.
- Klien membuka tautan undangan dan menggunakan wallet. Klien tidak perlu akun email aplikasi.
- Gunakan **Solana Devnet dan Memo Program**, tanpa membuat smart contract khusus.
- Status utama database cukup `pending` dan `approved`.

Fitur lanjutan yang dikeluarkan dari sprint ini: pembayaran/escrow, NFT, token, chat, negosiasi kontrak, banyak penandatangan, AI, serta manajemen proyek yang kompleks.

### 1.3 Apa yang sebenarnya dibuktikan?

| Dapat ditunjukkan oleh MVP | Batas maknanya |
|---|---|
| Wallet tertentu menandatangani transaksi dengan hash tertentu | Alamat wallet belum otomatis membuktikan identitas orang atau perusahaan |
| File memiliki hash sama dengan versi yang disetujui | Pemeriksaan berbasis byte; bukan penilaian kualitas atau kesamaan visual |
| Transaksi berhasil tercatat di cluster yang diperiksa | Devnet merupakan jaringan pengujian dan dapat mengalami reset |
| Bukti transaksi dapat diperiksa melalui RPC/Explorer | Ketersediaan riwayat tetap bergantung pada jaringan dan penyedia RPC |

Penggantian nama file saja tidak mengubah hash isinya. Mengedit isi, metadata internal, atau mengekspor ulang gambar dapat mengubah hash meskipun tampilannya mirip.

Database menyimpan judul dan nama file sebagai informasi aplikasi. Payload MVP hanya mengikat **aksi persetujuan, ID permintaan, dan hash file**. Jangan menyebut judul, nilai pembayaran, hak cipta, atau seluruh kontrak ikut ditandatangani jika data itu tidak dimasukkan ke payload.

## 2. Alur pengguna dan sistem

### 2.1 Alur lengkap

```mermaid
flowchart TD
    A[Freelancer membuat permintaan] --> B[Server menghitung hash dan menyimpan file]
    B --> C[Klien membuka tautan review]
    C --> D[Klien memeriksa file]
    D --> E{Wallet sesuai tujuan?}
    E -->|Tidak| F[Ganti wallet]
    F --> E
    E -->|Ya| G[Klien menyetujui transaksi Memo]
    G --> H{Bukti transaksi valid?}
    H -->|Belum tersedia| I[Cek ulang signature yang sama]
    I --> H
    H -->|Tidak valid| J[Tampilkan alasan penolakan]
    H -->|Valid| K[Simpan bukti persetujuan]
    K --> L[Pengguna memilih file untuk verifikasi]
    L --> M{Hash file cocok?}
    M -->|Ya| N[File cocok dengan versi disetujui]
    M -->|Tidak| O[File berbeda dari versi disetujui]
```

Jika klien belum ingin menyetujui, ia cukup berhenti pada halaman review dan menyampaikan revisi melalui kanal komunikasi yang sudah digunakan. Fitur penolakan atau komentar di aplikasi belum termasuk MVP.

### 2.2 Urutan teknis persetujuan

```mermaid
sequenceDiagram
    participant C as Browser klien
    participant A as API Sepakat
    participant S as Storage
    participant W as Wallet
    participant R as Solana Devnet
    C->>A: ID permintaan dan token review
    A->>C: Metadata dan URL file sementara
    C->>S: Unduh file asli
    C->>C: Hitung hash dan cocokkan
    C->>W: Minta tanda tangan persetujuan
    W->>R: Kirim transaksi Memo
    W-->>C: Signature transaksi
    C->>A: Signature dan token review
    A->>R: Ambil transaksi finalized
    R-->>A: Memo, signer, status, slot
    A->>A: Validasi lalu simpan bukti
    A-->>C: Status approved
```

### 2.3 Aturan agar bukti tidak keliru

1. Server menghitung hash dari **byte file yang diterima**, bukan mempercayai hash kiriman browser.
2. Browser klien mengunduh file asli dan memeriksa hash sebelum membuka proses persetujuan.
3. Wallet tujuan di permintaan harus sama dengan wallet penandatangan transaksi.
4. Backend memeriksa Memo Program ID, isi memo, ID permintaan, hash, signer, dan keberhasilan transaksi.
5. Signature yang baru diterima dari wallet belum berarti persetujuan berhasil. Status `approved` diberikan setelah pemeriksaan backend.
6. Retry menggunakan signature yang sama harus aman dan tidak membuat persetujuan ganda.
7. Halaman verifikasi memeriksa bukti on-chain dan kecocokan file sebagai dua pemeriksaan terpisah.

### 2.4 Status database dan status tampilan

| Status | Tempat | Makna |
|---|---|---|
| `pending` | Database | Permintaan dibuat; belum ada bukti valid yang disimpan |
| `awaiting_wallet` | UI | Menunggu tindakan pengguna di wallet |
| `submitted` | UI | Signature tersedia; transaksi masih diperiksa |
| `checking` | UI | Menunggu finality atau mengulang pemeriksaan RPC |
| `approved` | Database | Bukti valid telah disimpan |
| `unavailable` | UI verifikasi | RPC tidak dapat memastikan bukti saat ini |
| `match` / `mismatch` | UI verifikasi | Hasil perbandingan hash setelah bukti valid |

Timeout RPC tidak otomatis berarti transaksi gagal. Jangan langsung meminta tanda tangan baru sebelum memeriksa signature sebelumnya.

## 3. Arsitektur dan teknologi

### 3.1 Arsitektur

```mermaid
flowchart TD
    U[Browser pengguna] --> N[Next.js UI dan API]
    U --> W[Wallet klien]
    N --> D[Supabase Auth dan Database]
    N --> S[Supabase Storage privat]
    W --> R[Solana Devnet]
    N --> R
    U -->|URL sementara| S
```

| Komponen | Pilihan panduan | Fungsi |
|---|---|---|
| Web dan API | Next.js App Router + TypeScript | Satu proyek untuk halaman dan endpoint |
| Styling | Tailwind CSS | Mempercepat pembuatan UI |
| Akun freelancer | Supabase Auth | Login dan identitas pemilik permintaan |
| Database | Supabase PostgreSQL | Metadata permintaan dan referensi transaksi |
| File | Supabase Storage, bucket privat | Menyimpan file asli |
| Wallet | Wallet Adapter + Wallet Standard | Koneksi wallet kompatibel, misalnya Phantom |
| Transaksi | `@solana/web3.js@1` | Contoh API kelas `Transaction` dalam tutorial ini |
| Hash | SHA-256, Web Crypto dan Node Crypto | Sidik jari byte file |
| Deployment | Vercel | Menjalankan web dan API Next.js |

**Catatan versi SDK:** tutorial ini sengaja memakai API `web3.js` 1.x agar contoh Wallet Adapter, `Transaction`, dan `PublicKey` konsisten. Dokumentasi Solana menandai 1.x sebagai legacy dengan perbaikan kritis saja dan merekomendasikan Kit untuk kode baru. Untuk sprint singkat ini, gunakan satu jalur yang konsisten dan simpan lockfile. Setelah demo, evaluasi migrasi ke Kit. Jangan memasang `@solana/web3.js` tanpa `@1` untuk menyalin kode di bawah. [S3]

### 3.2 Pemisahan data

| Data | Lokasi | Dapat dilihat siapa? |
|---|---|---|
| File karya | Storage privat | Pemegang tautan review yang valid memperoleh URL sementara |
| Email akun, pemilik, token undangan dalam bentuk hash | Database | Backend dan pemilik sesuai aturan API |
| Judul, nama file, wallet tujuan | Database | Pemilik dan pemegang tautan review |
| ID permintaan, hash file, aksi approve | Memo transaksi | Publik pada cluster tersebut |
| Wallet signer dan signature | Transaksi / referensi database | Publik pada cluster tersebut |
| File untuk pemeriksaan ulang | Browser pemeriksa | Tidak perlu dikirim ke server |

Tautan review adalah **tautan pembawa akses**: orang yang mendapatkannya bisa membaca file, tetapi hanya wallet tujuan yang bisa menghasilkan bukti persetujuan yang diterima aplikasi. Bucket privat tidak mengubah sifat tautan undangan tersebut. Untuk demo, gunakan karya contoh yang tidak sensitif.

### 3.3 Halaman yang dibuat

| URL | Isi utama | Prioritas |
|---|---|---|
| `/` | Pitch singkat, tombol buat permintaan, tombol verifikasi | P1 |
| `/login` | Login freelancer dengan email/password | P0 |
| `/new` | Form judul, file, wallet tujuan | P0 |
| `/review/[id]#token=...` | Detail karya, buka file, koneksi wallet, setujui | P0 |
| `/verify/[id]` | Bukti transaksi dan pemilih file pembanding | P0 |
| `/dashboard` | Daftar permintaan milik akun | P1 |

`P0` berarti wajib untuk demo utama. `P1` dikerjakan setelah seluruh alur P0 berjalan.

## 4. Planning tiga hari

Halaman resmi Dev3pack mencantumkan **27–29 November 2026**. Pembagian berikut adalah jadwal kerja internal, bukan jam submission resmi. Cek jam dan zona waktu submission pada portal peserta; alokasikan penutupan pekerjaan setidaknya dua jam sebelum tenggat yang benar. [S1]

### Hari 1 — 27 November: fondasi dan alur file

| Blok | Pekerjaan | Hasil yang harus terlihat |
|---|---|---|
| 30–45 menit | Kunci scope, peran, kontrak API, satu contoh karya | Semua anggota memakai format data yang sama |
| 60–90 menit | Buat proyek, repository, env, Supabase, wallet Devnet | Web lokal berjalan; akun demo bisa login |
| 2–3 jam | Upload privat, SHA-256 server, record permintaan | Satu file dapat diajukan dan tautan review dibuat |
| 1–2 jam | Halaman review, download, hash ulang browser | Orang lain bisa membuka dan memeriksa file |
| 45–60 menit | Percobaan transaksi Memo kecil oleh penanggung jawab Solana | Ada satu transaksi nyata di Devnet |
| 30 menit | Integrasi dan commit yang bisa dijalankan | Demo upload → review berjalan |

**Gerbang hari 1:** file yang sama menghasilkan hash sama di server dan browser; percobaan Memo dapat ditemukan di Explorer. Jika belum, tunda dashboard dan desain tambahan.

### Hari 2 — 28 November: persetujuan dan pembuktian

| Blok | Pekerjaan | Hasil yang harus terlihat |
|---|---|---|
| 1–2 jam | Wallet provider, pemeriksaan wallet tujuan, tombol approve | Wallet yang salah tidak dapat melanjutkan |
| 2–3 jam | Memo persetujuan, verifikasi transaksi di backend | Status berubah setelah bukti on-chain valid |
| 1–2 jam | Halaman verifikasi dengan hash lokal | File asli cocok; file berbeda tidak cocok |
| 1 jam | Retry, idempotensi, wallet reject, RPC pending | Gagal sementara tidak menghasilkan status palsu |
| 1–2 jam | Deploy pertama dan uji dari laptop anggota lain | Tautan web dapat diakses tim |

**Gerbang hari 2:** satu alur upload → review → approve → verify selesai pada web yang dideploy.

### Hari 3 — 29 November: stabilisasi dan submission

| Blok | Pekerjaan | Hasil yang harus terlihat |
|---|---|---|
| 1–2 jam | Jalankan matriks pengujian | Jalur utama dan penolakan penting lolos |
| 1 jam | Rapikan loading, pesan error, tampilan bukti | Demo mudah dipahami tanpa penjelasan teknis panjang |
| 1–2 jam | README, video demo, materi pitch | Semua tautan dan materi siap |
| 30–60 menit | Gladi demo dari browser bersih | Anggota lain dapat mengulang alur |
| Buffer ≥2 jam | Perbaikan terakhir dan kirim sesuai portal | Submission diterima sebelum tenggat |

Durasi di atas adalah estimasi kerja, bukan jaminan. Jika mulai terlambat pada 27 November, pindahkan sisa blok hari 1 ke awal hari 2 dan hilangkan fitur P1 terlebih dahulu. Jangan menghilangkan pemeriksaan signer, memo, atau hash demi mempercepat.

### Urutan kerja yang paling penting

Mulai dari hash file → percobaan Memo → upload dan review → sambungkan persetujuan → verifikasi → deploy → rapikan UI. Percobaan Memo dikerjakan dini agar masalah wallet/RPC diketahui sebelum hari terakhir.

## 5. Pembagian tugas tim

Jumlah anggota tim belum ditentukan dalam konteks yang tersedia, sehingga pembagian menggunakan **peran**, bukan asumsi jumlah orang.

| Peran | Tanggung jawab | Serah-terima ke tim |
|---|---|---|
| A — Web dan pengalaman pengguna | Form, review, verify, state UI | Halaman memanggil API sesuai kontrak |
| B — Backend dan data | Auth, upload, database, token review, endpoint | Data konsisten; akses file sesuai izin |
| C — Solana dan integrasi | Memo, wallet, validasi chain, retry, deployment | Bukti approval valid dan dapat diverifikasi |
| D — Pengujian dan demo | Test case, data contoh, pitch, dokumentasi | Rekaman demo dan checklist submission |

- **Dua orang:** orang pertama A + D; orang kedua B + C. Integrasikan minimal dua kali sehari.
- **Tiga orang:** masing-masing A, B, C; D dibagi bersama.
- **Empat orang:** masing-masing memegang satu peran.

Gunakan cabang seperti `feat/create-review`, `feat/storage-api`, dan `feat/approval-proof`. Tentukan satu orang yang menyatukan perubahan. Commit `package-lock.json`; anggota lain memasang dependency dengan `npm ci`.

## 6. Tutorial implementasi

### Langkah 0 — Persiapan akun dan perangkat

Siapkan VS Code, Git, Node.js **24 LTS**, browser desktop, akun GitHub, Supabase, Vercel, dan wallet yang mendukung Solana Devnet. Gunakan wallet pengujian untuk demo. Tutorial ini tidak membutuhkan Rust, Anchor, atau deployment program baru.

1. Unduh Node.js dari [situs resmi](https://nodejs.org/en/download/).
2. Buka terminal PowerShell atau terminal VS Code.
3. Periksa instalasi:

```bash
node --version
npm --version
git --version
```

4. Aktifkan jaringan Devnet pada wallet sesuai pengaturan wallet yang dipakai.
5. Ambil SOL Devnet dari [Solana Faucet](https://faucet.solana.com/); gunakan alamat publik wallet klien.
6. Siapkan dua file contoh: `logo-disetujui.png` dan `logo-diubah.png`. File kedua harus memiliki perubahan isi, bukan sekadar perubahan nama.

SOL Devnet digunakan untuk biaya transaksi pengujian dan tidak perlu dibeli. Endpoint RPC publik dibatasi dan Devnet dapat direset. Jangan menjanjikan keabadian bukti dari prototipe Devnet. [S4]

**Checkpoint:** web dapat dibuat di laptop, wallet menampilkan alamat publik, dan wallet memiliki saldo Devnet untuk transaksi.

### Langkah 1 — Membuat proyek web

```bash
npx create-next-app@latest sepakat --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
cd sepakat
npm install @solana/web3.js@1 @solana/wallet-adapter-base @solana/wallet-adapter-react @solana/wallet-adapter-react-ui @supabase/supabase-js buffer server-only
npm run dev
```

Jika ada pertanyaan tambahan dari generator, gunakan pilihan default. Buka [http://localhost:3000](http://localhost:3000). Next.js menyediakan halaman dan handler API dalam proyek yang sama. [S2]

Sesudah berhasil, commit manifest dan lockfile. Semua anggota harus memakai versi dari lockfile yang sama. Jangan mengatasi konflik dependency dengan `--force` tanpa mengetahui paket yang bertentangan.

### Langkah 2 — Menyiapkan Supabase

1. Buat satu proyek Supabase untuk tim.
2. Di Auth, buat akun email/password demo untuk freelancer melalui pengelolaan pengguna. Gunakan akun yang sudah dikonfirmasi agar tidak bergantung pada pengiriman email saat presentasi.
3. Buat bucket Storage bernama `deliverables` dengan **public = false**.
4. Tetapkan batas ukuran bucket 3.145.728 byte dan tipe `image/png`, `image/jpeg`; tambahkan `application/pdf` saat PDF diimplementasikan.
5. Ambil Project URL, publishable key, dan secret key dari pengaturan API proyek.
6. Buat `.env.local` di root proyek:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY=YOUR_SERVER_SECRET_KEY
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
SOLANA_RPC_URL=https://api.devnet.solana.com
```

Nilai `NEXT_PUBLIC_` masuk ke browser. `SUPABASE_SECRET_KEY` hanya untuk server. URL RPC browser juga terlihat publik; jika nanti memakai penyedia RPC berbayar, pakai pembatasan domain/kuota yang sesuai. Publishable key bukan pengganti otorisasi pengguna. [S7]

Restart `npm run dev` setelah mengubah env. Pastikan `.env.local` tidak masuk Git; bagikan `.env.example` yang hanya berisi placeholder.

### Langkah 3 — Membuat tabel permintaan

Buka SQL Editor Supabase dan jalankan SQL ini sekali pada proyek baru:

```sql
create table public.approval_requests (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  title text not null check (char_length(title) between 1 and 120),
  client_wallet text not null,
  file_name text not null,
  file_mime text not null,
  file_size integer not null check (file_size > 0 and file_size <= 3145728),
  storage_path text not null unique,
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  review_token_hash text not null check (review_token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending', 'approved')),
  approval_signature text unique,
  approval_slot bigint,
  chain_block_time timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint approval_fields_consistent check (
    (status = 'pending' and approval_signature is null
      and approval_slot is null and verified_at is null)
    or
    (status = 'approved' and approval_signature is not null
      and approval_slot is not null and verified_at is not null)
  )
);

alter table public.approval_requests enable row level security;
revoke all on table public.approval_requests from anon, authenticated;
grant all on table public.approval_requests to service_role;
```

Rancangan ini menggunakan **API server sebagai pintu akses data**. Browser tidak membaca/menulis tabel secara langsung. Secret key dapat melewati RLS, sehingga tiap endpoint harus memeriksa login atau token undangan sebelum membaca data.

Jangan menambahkan policy “semua orang boleh membaca/menulis” pada tabel atau `storage.objects`. Supabase Auth tetap dapat dipakai untuk login; pencabutan akses tabel aplikasi di atas tidak menonaktifkan Auth.

Tidak perlu endpoint edit file atau edit wallet tujuan. Jika ada revisi, buat record baru. Kolom `chain_block_time` adalah perkiraan waktu blok jika tersedia; `verified_at` adalah waktu server memeriksa bukti, bukan waktu tanda tangan pengguna.

### Langkah 4 — Menentukan struktur file

| File | Tugas |
|---|---|
| `src/app/layout.tsx` | Layout dan provider |
| `src/app/login/page.tsx` | Login akun freelancer |
| `src/app/new/page.tsx` | Form permintaan |
| `src/app/review/[id]/page.tsx` | Review dan persetujuan |
| `src/app/verify/[id]/page.tsx` | Pemeriksaan bukti dan hash file lokal |
| `src/app/api/requests/route.ts` | POST membuat permintaan; GET daftar milik pengguna |
| `src/app/api/requests/[id]/route.ts` | GET data review setelah token diverifikasi |
| `src/app/api/requests/[id]/finalize/route.ts` | POST verifikasi signature dan simpan persetujuan |
| `src/app/api/proofs/[id]/route.ts` | GET bukti publik minimum dan cek ulang chain |
| `src/components/solana-provider.tsx` | Context koneksi wallet |
| `src/components/wallet-button.tsx` | Tombol koneksi tanpa SSR |
| `src/components/approve-button.tsx` | Proses persetujuan dan pemulihan signature |
| `src/lib/hash.ts` | SHA-256 di browser |
| `src/lib/memo.ts` | Format memo yang dipakai client dan server |
| `src/lib/supabase-browser.ts` | Client Supabase untuk Auth |
| `src/lib/supabase-server.ts` | Client Supabase khusus server |
| `src/lib/verify-approval.ts` | Validasi bukti transaksi |

Pada Next.js App Router saat ini, parameter dinamis server dapat berupa Promise. Gunakan pola `const { id } = await params` dalam handler dinamis. `useWallet`, `window`, dan `crypto.subtle` browser berada di komponen/modul client. [S10]

### Langkah 5 — Menyiapkan client Supabase dan login

Isi `src/lib/supabase-browser.ts`:

```ts
import { createClient } from "@supabase/supabase-js";

export const supabaseBrowser = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
);
```

Isi `src/lib/supabase-server.ts`:

```ts
import "server-only";
import { createClient } from "@supabase/supabase-js";

export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

export async function requireUser(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new Error("UNAUTHORIZED");

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  return data.user;
}
```

Pada halaman `/login`, buat Client Component dengan field email dan password serta tombol masuk. Handler submit memanggil:

```ts
const { error } = await supabaseBrowser.auth.signInWithPassword({
  email,
  password,
});
if (error) {
  setMessage("Login gagal. Periksa email dan password.");
  return;
}
router.push("/new");
```

`email`, `password`, dan `setMessage` berasal dari state form; `router` berasal dari `useRouter` pada `next/navigation`. Saat memanggil API pembuatan permintaan, ambil `session.access_token` dari client lalu kirim sebagai Bearer token. Backend memverifikasi token dengan `getUser`, bukan sekadar mempercayai `owner_id` kiriman browser. [S8]

**Checkpoint:** akun demo bisa login dan endpoint tanpa Bearer token menghasilkan HTTP 401.

### Langkah 6 — Membuat hash file di browser

Isi `src/lib/hash.ts`:

```ts
export async function sha256File(file: Blob): Promise<string> {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
```

Fungsi ini menghitung isi file, bukan nama, URL, atau string base64. Jalankan pada localhost atau HTTPS karena Web Crypto memerlukan secure context. [S6]

Uji awal: pilih file yang sama dua kali dan bandingkan hash. Setelah itu ubah isi file, lalu hitung lagi. Hasil kedua harus berbeda.

### Langkah 7 — Membuat format memo bersama

Isi `src/lib/memo.ts`:

```ts
export const MEMO_PROGRAM_ID =
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

export function approvalMemo(id: string, hash: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
    throw new Error("INVALID_REQUEST_ID");
  }
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("INVALID_HASH");
  return `sepakat:v1:approve:${id}:${hash}`;
}
```

`sepakat` membedakan aplikasi; `v1` membedakan format; `approve` menjelaskan tindakan; UUID mengikat permintaan; SHA-256 mengikat file. Memo ini berukuran 120 byte ASCII untuk UUID standar dan hash 64 karakter.

Alamat klien tidak perlu diulang di teks karena diperiksa sebagai signer transaksi. Memo Program memeriksa bahwa akun yang diberikan pada instruksi merupakan signer. [S5]

### Langkah 8 — Membuat API upload dan permintaan

Kontrak endpoint:

| Endpoint | Otorisasi | Input | Output minimum |
|---|---|---|---|
| `POST /api/requests` | Bearer token akun freelancer | FormData: `title`, `clientWallet`, `file` | `id`, `reviewToken`, `fileSha256` |
| `GET /api/requests` | Bearer token | Tidak ada | Daftar record milik `user.id` |
| `GET /api/requests/:id` | `X-Review-Token` | UUID pada path | Metadata aman + URL file sementara |
| `POST /api/requests/:id/finalize` | `X-Review-Token` | JSON `{ "signature": "..." }` | `approved`, `checking`, atau error |
| `GET /api/proofs/:id` | Publik | UUID pada path | Bukti minimum yang telah dicek ulang |

Token review dibuat dengan `randomBytes(32).toString("base64url")`; simpan hanya SHA-256 token di database. Token asli diberikan kepada pembuat permintaan saat pembuatan berhasil. Tautan review adalah `/review/ID#token=TOKEN`.

Fragment `#token=...` dibaca oleh browser lalu dikirim sebagai header `X-Review-Token`. Jangan menaruh token undangan dalam memo, respons bukti publik, log aplikasi, atau analytics. Siapa pun yang mendapatkan token dapat membaca file.

Buat `POST` di `src/app/api/requests/route.ts` dengan urutan berikut:

1. Ekspor `runtime = "nodejs"`; panggil `requireUser(request)`.
2. Baca `await request.formData()` dan validasi judul 1–120 karakter.
3. Pastikan `file` adalah `File`, tidak kosong, dan maksimal 3.145.728 byte.
4. Periksa jenis file dari byte awal; jangan hanya mempercayai ekstensi atau `file.type`.
5. Validasi wallet dengan `new PublicKey(clientWallet)`. Untuk MVP yang meminta wallet biasa menandatangani, tolak alamat yang tidak on-curve melalui `PublicKey.isOnCurve(publicKey.toBytes())`.
6. Hitung SHA-256 dari Buffer file di server.
7. Buat UUID, token review, dan path storage `${user.id}/${id}/original`.
8. Upload byte asli dengan `upsert: false`. Jangan kompres, resize, atau transform file.
9. Insert satu record menggunakan `owner_id: user.id` dan `status: "pending"`.
10. Jika insert gagal setelah upload berhasil, hapus objek upload tersebut sebagai cleanup.
11. Kembalikan HTTP 201 dengan ID, token asli, dan hash. Respons diberi `Cache-Control: no-store`.

Cuplikan inti untuk langkah 6–8, ditempatkan **di dalam handler setelah validasi**:

```ts
// Import di bagian atas file route:
// import { createHash, randomBytes, randomUUID } from "node:crypto";
// import { supabaseAdmin } from "@/lib/supabase-server";

const bytes = Buffer.from(await file.arrayBuffer());
const fileSha256 = createHash("sha256").update(bytes).digest("hex");
const id = randomUUID();
const reviewToken = randomBytes(32).toString("base64url");
const reviewTokenHash = createHash("sha256")
  .update(reviewToken, "utf8")
  .digest("hex");
const storagePath = `${user.id}/${id}/original`;

const { error: uploadError } = await supabaseAdmin.storage
  .from("deliverables")
  .upload(storagePath, bytes, { contentType: detectedMime, upsert: false });
if (uploadError) throw new Error("UPLOAD_FAILED");
```

`file`, `user`, dan `detectedMime` adalah hasil langkah validasi sebelumnya, bukan nilai placeholder yang boleh dipercaya dari client. Untuk pemeriksaan dasar, PNG dimulai dengan byte `89 50 4E 47 0D 0A 1A 0A`; JPEG dengan `FF D8 FF`; PDF dengan `%PDF-`. Pemeriksaan ini hanya penyaringan format, bukan pemindaian konten berbahaya.

Pada form `/new`, ambil sesi dan kirim FormData:

```ts
const { data: { session } } = await supabaseBrowser.auth.getSession();
if (!session) throw new Error("Silakan login terlebih dahulu.");

const formData = new FormData();
formData.set("title", title);
formData.set("clientWallet", clientWallet);
formData.set("file", selectedFile);

const response = await fetch("/api/requests", {
  method: "POST",
  headers: { Authorization: `Bearer ${session.access_token}` },
  body: formData,
});
if (!response.ok) throw new Error("Permintaan belum berhasil dibuat.");

const result = await response.json();
const reviewUrl = `${location.origin}/review/${result.id}#token=${result.reviewToken}`;
```

Tampilkan tautan dengan tombol salin setelah berhasil. Jangan menampilkan status sukses sebelum upload dan insert keduanya selesai. Jika tautan hilang, MVP dapat membuat permintaan baru; jangan mengembalikan token asli dari daftar publik.

**Checkpoint:** file ada di bucket privat, record memiliki hash 64 karakter, dan tautan review dapat disalin.

### Langkah 9 — Membuat halaman review

Untuk `GET /api/requests/[id]`:

1. Validasi UUID path dan format token header.
2. Hash token kiriman dan cocokkan dengan `review_token_hash` milik record tersebut.
3. Jika record tidak ada atau token salah, gunakan respons 404 generik.
4. Buat signed URL selama **300 detik** dari `storage_path` menggunakan server Supabase.
5. Kembalikan hanya `id`, `title`, `file_name`, `file_mime`, `file_size`, `file_sha256`, `client_wallet`, `status`, dan `signedUrl`.
6. Gunakan `Cache-Control: no-store`. Jangan mengembalikan `owner_id`, email, token hash, atau secret key.

Signed URL memberikan akses sementara ke objek privat. Saat kedaluwarsa, browser meminta URL baru dengan token review yang sama. [S9]

Pada Client Component review:

```ts
const token = new URLSearchParams(location.hash.slice(1)).get("token");
if (!token) throw new Error("Tautan review tidak lengkap.");

const response = await fetch(`/api/requests/${id}`, {
  headers: { "X-Review-Token": token },
  cache: "no-store",
});
if (!response.ok) throw new Error("Permintaan tidak ditemukan atau akses tidak valid.");
const detail = await response.json();

const fileResponse = await fetch(detail.signedUrl, { cache: "no-store" });
if (!fileResponse.ok) throw new Error("File belum dapat diunduh.");
const reviewedBlob = await fileResponse.blob();
const actualHash = await sha256File(reviewedBlob);
if (actualHash !== detail.file_sha256) {
  throw new Error("Isi file tidak cocok dengan permintaan. Persetujuan diblokir.");
}
```

Baca `location` dalam event handler atau `useEffect`, bukan ketika server merender halaman. Tampilkan preview PNG/JPEG dari `URL.createObjectURL(reviewedBlob)` agar yang dilihat adalah byte yang sudah diperiksa. Panggil `URL.revokeObjectURL` saat preview diganti/unmount. PDF boleh dibuka/diunduh dahulu sebelum tombol persetujuan digunakan.

Tampilkan:

- Judul, nama file, ukuran, dan alamat wallet tujuan.
- Preview atau tombol buka file asli.
- Indikator “File sudah diperiksa”.
- Checkbox: **“Saya menyetujui versi file yang ditampilkan pada permintaan ini.”**
- Tombol wallet dan tombol **Setujui versi ini**.

Tombol persetujuan aktif hanya jika file sudah diverifikasi, checkbox dicentang, wallet sesuai, status masih `pending`, dan tidak sedang mengirim transaksi. Jika detail/file berubah, reset checkbox dan hasil verifikasi file.

### Langkah 10 — Menghubungkan wallet

Isi `src/components/solana-provider.tsx`:

```tsx
"use client";

import { useMemo, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";

export function SolanaProvider({ children }: { children: ReactNode }) {
  const wallets = useMemo(() => [], []);
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL!;

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
```

Dalam `src/app/layout.tsx`, tambahkan import `@solana/wallet-adapter-react-ui/styles.css`, import provider tersebut, dan bungkus `children` dengan `<SolanaProvider>{children}</SolanaProvider>` di dalam `<body>`. Pertahankan import `globals.css` bawaan proyek.

Isi `src/components/wallet-button.tsx`:

```tsx
"use client";

import dynamic from "next/dynamic";

const Button = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((module) => module.WalletMultiButton),
  { ssr: false }
);

export function WalletButton() {
  return <Button />;
}
```

Wallet Standard menemukan wallet yang kompatibel tanpa memasang kumpulan adapter semua wallet. Gunakan hook `useWallet()` untuk alamat dan `useConnection()` untuk RPC. [S3]

**Checkpoint:** halaman review dapat menghubungkan wallet dan menampilkan `publicKey.toBase58()` yang benar.

### Langkah 11 — Mengirim transaksi persetujuan

Cuplikan berikut adalah fungsi inti untuk `approve-button.tsx`. Komponen pemanggil memperoleh `wallet` dari `useWallet()` dan `connection` dari `useConnection()`. Nilai `reviewedHash` hanya diisi dari byte yang sudah diperiksa pada langkah 9.

```ts
import { Buffer } from "buffer";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import type { Connection } from "@solana/web3.js";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import { approvalMemo, MEMO_PROGRAM_ID } from "@/lib/memo";

type ApprovalInput = {
  id: string;
  fileSha256: string;
  clientWallet: string;
  reviewToken: string;
  reviewedHash: string;
  consent: boolean;
};

export async function submitApproval(
  input: ApprovalInput,
  wallet: WalletContextState,
  connection: Connection
) {
  if (!input.consent || input.reviewedHash !== input.fileSha256) {
    throw new Error("Periksa file dan centang persetujuan terlebih dahulu.");
  }
  if (!wallet.publicKey || wallet.publicKey.toBase58() !== input.clientWallet) {
    throw new Error("Hubungkan wallet klien yang tercantum pada permintaan.");
  }

  // Jika sudah pernah terkirim, cek signature sebelumnya tanpa tanda tangan baru.
  const recoveryKey = `sepakat:${input.id}:signature`;
  let signature = sessionStorage.getItem(recoveryKey);

  if (!signature) {
    const latest = await connection.getLatestBlockhash("confirmed");
    const instruction = new TransactionInstruction({
      programId: new PublicKey(MEMO_PROGRAM_ID),
      keys: [{ pubkey: wallet.publicKey, isSigner: true, isWritable: false }],
      data: Buffer.from(approvalMemo(input.id, input.fileSha256), "utf8"),
    });
    const transaction = new Transaction({
      feePayer: wallet.publicKey,
      recentBlockhash: latest.blockhash,
    }).add(instruction);

    signature = await wallet.sendTransaction(transaction, connection, {
      preflightCommitment: "confirmed",
      skipPreflight: false,
    });
    sessionStorage.setItem(recoveryKey, signature);
    // Simpan juga batas blockhash untuk membantu pemeriksaan transaksi kedaluwarsa.
    sessionStorage.setItem(`${recoveryKey}:blockheight`, String(latest.lastValidBlockHeight));
  }

  const response = await fetch(`/api/requests/${input.id}/finalize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Review-Token": input.reviewToken,
    },
    body: JSON.stringify({ signature }),
  });

  if (response.status === 202 || response.status === 503) {
    return { status: "checking" as const, signature };
  }
  if (!response.ok) throw new Error("Bukti belum diterima. Periksa pesan endpoint.");

  const result = await response.json();
  if (result.status !== "approved") throw new Error("Respons persetujuan tidak valid.");
  sessionStorage.removeItem(recoveryKey);
  sessionStorage.removeItem(`${recoveryKey}:blockheight`);
  return { status: "approved" as const, signature };
}
```

Komponen tombol mengelola `busy` dan memanggil fungsi dalam `try/catch/finally`. Ketika hasil `checking`, tampilkan signature, tautan Explorer, dan tombol **Cek status lagi**. Boleh polling endpoint finalize setiap 3–5 detik dengan batas 30–60 detik; jangan mengirim transaksi baru saat polling.

Simpan signature secepat mungkin setelah wallet mengembalikannya. Untuk recovery setelah tab ditutup, sediakan input signature manual. `sessionStorage` membantu reload tab yang sama, tetapi bukan penyimpanan bukti permanen.

Jika transaksi benar-benar gagal, backend mengembalikan alasan. Jika blockhash habis dan pemeriksaan riwayat tidak menemukan keberhasilan, UI dapat menawarkan pembuatan transaksi baru setelah pemeriksaan itu; hapus signature recovery hanya pada langkah eksplisit tersebut. Jangan menghapusnya hanya karena request timeout.

### Langkah 12 — Memverifikasi bukti di backend

Isi `src/lib/verify-approval.ts`:

```ts
import "server-only";
import { Connection } from "@solana/web3.js";
import { approvalMemo, MEMO_PROGRAM_ID } from "@/lib/memo";

type ExpectedApproval = {
  id: string;
  file_sha256: string;
  client_wallet: string;
};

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
```

Validator ini menerima satu memo top-level dengan format persis yang dibuat aplikasi, serta transaksi legacy/v0 yang dapat dibaca SDK yang dipakai. Jangan menyamakan hasil parser yang tidak dikenali dengan bukti valid. Jika RPC melempar error, handler mengembalikan 503; jika transaksi belum ditemukan pada commitment finalized, kembalikan 202. RPC dapat mengembalikan `null` ketika transaksi belum ditemukan/terkonfirmasi. [S11]

Pemeriksaan signer di atas berarti wallet tujuan benar-benar ikut menandatangani transaksi yang memuat memo. Sekadar menemukan alamatnya sebagai akun non-signer tidak cukup. Jangan mengganti pemeriksaan instruksi dengan pencarian substring pada log.

**Alur `POST /api/requests/[id]/finalize`:**

1. Periksa token review seperti langkah 9.
2. Ambil record dari database. Gunakan hash dan wallet pada record tersebut sebagai `expected`, bukan dari body.
3. Validasi signature sebagai string base58 dengan batas panjang yang wajar; bila memakai decoder, hasil harus 64 byte. Signature kosong atau tidak valid menghasilkan 400.
4. Jika record sudah approved dengan signature sama, balas sukses idempoten.
5. Jika sudah approved dengan signature berbeda, balas 409 dan arahkan ke bukti yang ada.
6. Panggil `verifyApproval` dan petakan hasil: `pending` → 202; `unavailable`/error RPC → 503; `invalid` → 422.
7. Jika valid, update secara bersyarat: `WHERE id = ... AND status = 'pending'`.
8. Isi `approval_signature`, `approval_slot`, `chain_block_time` jika tersedia, `verified_at`, dan `status = 'approved'` dalam satu update.
9. Jika update tidak mengubah record karena request bersamaan, baca lagi: signature sama berarti sukses idempoten; berbeda berarti 409.

Cuplikan update setelah bukti valid:

```ts
const { data: updated, error } = await supabaseAdmin
  .from("approval_requests")
  .update({
    status: "approved",
    approval_signature: proof.signature,
    approval_slot: proof.slot,
    chain_block_time: proof.blockTime === null
      ? null
      : new Date(proof.blockTime * 1000).toISOString(),
    verified_at: new Date().toISOString(),
  })
  .eq("id", record.id)
  .eq("status", "pending")
  .select("id, status, approval_signature")
  .maybeSingle();
```

Tangani `error` dan kasus `updated === null` sesuai langkah 9. Pembatas `unique` pada signature ikut mencegah signature yang sama dipakai pada dua record. Pengikatan UUID di memo mencegah transaksi permintaan A dianggap persetujuan permintaan B.

**Checkpoint:** signature dari wallet salah, hash salah, atau ID permintaan lain ditolak; transaksi yang benar dapat mengubah status satu kali.

### Langkah 13 — Membuat halaman verifikasi

Pada `GET /api/proofs/[id]`:

1. Validasi UUID dan ambil record approved. Untuk pending/tidak ditemukan, balas 404 generik tanpa data pribadi.
2. Panggil `verifyApproval(record.approval_signature, record)` lagi.
3. Jika bukti tidak dapat dipastikan, balas `chainStatus: "unavailable"` atau error yang sesuai; jangan berikan status verified.
4. Jika valid, kembalikan `id`, `fileSha256`, `clientWallet`, `signature`, `slot`, `blockTime`, dan `chainStatus: "valid"`.
5. Jangan mengembalikan file, signed URL, judul privat, email, atau token review. Gunakan `Cache-Control: no-store` untuk MVP.

Di halaman `/verify/[id]`, tampilkan **dua hasil**:

| Pemeriksaan | Contoh teks |
|---|---|
| Bukti persetujuan | “Persetujuan wallet terverifikasi pada Solana Devnet.” |
| Kecocokan file | “File ini cocok dengan versi yang disetujui.” |

Pengguna memilih file lokal. Browser menjalankan:

```ts
if (proof.chainStatus !== "valid") {
  throw new Error("Bukti persetujuan belum dapat diverifikasi.");
}

const actualHash = await sha256File(selectedFile);
const matches = actualHash === proof.fileSha256;
const message = matches
  ? "File ini cocok dengan versi yang disetujui."
  : "File ini berbeda dari versi yang disetujui.";
```

Tampilkan hash lengkap melalui tombol “Lihat detail”, alamat wallet, signature, dan Explorer:

```ts
const explorerUrl =
  `https://explorer.solana.com/tx/${encodeURIComponent(proof.signature)}?cluster=devnet`;
```

File untuk verifikasi **tidak dikirim ke API**. Hanya hash yang dihitung di browser lalu dibandingkan. Bila file berbeda, jangan menulis “file palsu” karena perubahan bisa merupakan revisi yang sah.

Pengguna yang ingin memeriksa secara independen dapat membuka Explorer pada cluster Devnet, membaca memo, memeriksa signer, dan membandingkan hash file. Identitas manusia di balik wallet dan pemetaan permintaan tetap memerlukan konteks di luar blockchain.

### Langkah 14 — Menangani akses dan error secara konsisten

| Kondisi | HTTP / perilaku |
|---|---|
| Login tidak ada/tidak valid | 401 |
| Form, UUID, tipe file, atau signature tidak valid | 400 |
| File terlalu besar | 413 |
| Token review salah atau record tidak ditemukan | 404 generik |
| Transaksi belum terlihat finalized | 202, cek ulang signature yang sama |
| Sudah disetujui dengan signature berbeda | 409 |
| Bukti transaksi bertentangan dengan permintaan | 422 |
| RPC/storage sementara tidak tersedia | 503 dan opsi coba lagi |

Tampilkan pesan yang bisa ditindaklanjuti, misalnya “Hubungkan wallet yang dituju”, “File terlalu besar”, atau “Transaksi sedang diperiksa”. Log server cukup mencatat ID permintaan dan kode error; jangan mencatat token akses atau secret key.

Untuk demo publik, batasi pembuatan permintaan pada akun tim yang sudah disiapkan. Tambahkan rate limit di hosting/API untuk upload dan pembacaan proof. Sebelum membuka registrasi umum, diperlukan kuota penyimpanan per pengguna dan pembatasan request yang tersimpan bersama, bukan variabel memori satu instance.

## 7. Pengujian dan troubleshooting

### 7.1 Matriks pengujian

| No. | Skenario | Hasil yang diharapkan |
|---|---|---|
| 1 | Akun demo login dan upload PNG valid | Permintaan pending dan tautan review terbentuk |
| 2 | File kosong, terlalu besar, atau tipe tidak didukung | Ditolak sebelum tersimpan |
| 3 | Hash file dihitung server dan browser | Keduanya sama |
| 4 | Tautan review kehilangan token atau token salah | Tidak mendapat metadata maupun URL file |
| 5 | URL storage asli tanpa izin | File tidak terbuka melalui URL publik biasa |
| 6 | Klien menghubungkan wallet yang berbeda | Tombol approve tidak aktif; backend juga menolak bukti salah |
| 7 | Pengguna menolak dialog wallet | Status tetap pending |
| 8 | Wallet tujuan mengirim transaksi yang benar | Approved setelah bukti finalized valid |
| 9 | Signature transaksi berhasil tetapi tanpa memo yang benar | Ditolak |
| 10 | Memo punya hash/UUID yang berbeda | Ditolak |
| 11 | Wallet tujuan hanya tercantum sebagai non-signer | Ditolak |
| 12 | Dua request finalize bersamaan atau tombol diklik dua kali | Maksimal satu persetujuan tersimpan |
| 13 | Transaksi terkirim, API timeout, lalu reload | Signature lama diperiksa kembali |
| 14 | File asli dipilih di halaman verify | Bukti valid dan file cocok |
| 15 | Isi file diubah | Bukti tetap dapat valid; kecocokan file gagal |
| 16 | Hanya nama file diubah | Hash tetap cocok |
| 17 | RPC sedang gagal | Tidak menampilkan “terverifikasi” baru |
| 18 | Signed URL expired | Review meminta URL baru menggunakan token valid |
| 19 | Pengguna lain meminta dashboard | Hanya mendapat record miliknya |
| 20 | Pemeriksaan bundle/env aplikasi | Secret key dan token privat tidak masuk kode publik |

Prioritaskan pengujian manual end-to-end pada deployment dan pengujian unit untuk validator transaksi. Mock validator harus mencakup signer salah, ID/hash salah, transaksi gagal, respons null, dan retry idempoten. Mock saja tidak membuktikan integrasi wallet sudah berjalan.

### 7.2 Masalah umum

| Masalah | Kemungkinan penyebab | Langkah perbaikan |
|---|---|---|
| Wallet tidak muncul | Extension belum aktif atau halaman belum dimuat ulang | Aktifkan wallet kompatibel lalu refresh |
| Signature tidak ditemukan | Cluster salah atau transaksi belum finalized | Cek Devnet pada RPC/Explorer; ulangi pemeriksaan |
| `429` / `403` dari RPC | Batas endpoint publik atau pembatasan akses | Kurangi polling; pakai endpoint Devnet tim yang sesuai |
| SOL tidak cukup | Wallet klien belum memiliki SOL Devnet | Gunakan faucet resmi |
| `Blockhash not found` / expired | Dialog wallet terlalu lama atau blockhash lama | Cek signature lama dahulu; buat transaksi baru bila diperlukan |
| `crypto.subtle` tidak tersedia | Halaman bukan secure context | Gunakan localhost atau HTTPS |
| `Buffer is not defined` | Import Buffer pada kode client belum ada | Gunakan `import { Buffer } from "buffer"` |
| Hash berbeda saat review | File diubah, ditransform, atau byte berbeda | Bandingkan file asli; nonaktifkan transformasi |
| Storage 403 | Signed URL/token salah atau kedaluwarsa | Minta URL baru melalui endpoint berizin |
| Login berhasil tetapi API 401 | Bearer token tidak dikirim atau sesi berakhir | Ambil sesi terbaru dan login ulang bila perlu |
| Error `window is not defined` | API browser dijalankan di server | Pindahkan ke Client Component dan effect/event |
| Payload terlalu besar setelah deploy | Batas hosting atau multipart overhead | Pertahankan batas aplikasi 3 MiB; cek batas hosting |

## 8. Deployment dan demo

### 8.1 Deployment

1. Pastikan seluruh perubahan terintegrasi dan `.env.local` tidak di-commit.
2. Jalankan dari root proyek:

```bash
npx tsc --noEmit
npx eslint .
npm run build
```

3. Perbaiki error yang relevan sampai build berhasil.
4. Push ke repository tim yang telah dibuat.
5. Import repository tersebut ke Vercel dan gunakan preset Next.js.
6. Isi variabel environment sesuai `.env.local`; jangan mengubah server secret menjadi variabel `NEXT_PUBLIC_`.
7. Deploy, lalu buka URL HTTPS hasil deployment.
8. Sesuaikan Site URL/redirect yang dipakai pada konfigurasi Auth Supabase dengan domain aplikasi.
9. Ulangi alur inti dari perangkat anggota lain. Pastikan API dan wallet menggunakan Devnet.

Batas file 3 MiB dipilih agar demo sederhana tidak memerlukan alur upload besar. Batas request hosting bisa berbeda menurut konfigurasi; periksa dokumentasi Vercel jika menaikkan batas aplikasi. [S12]

### 8.2 Skenario demo sekitar tiga menit

| Waktu | Tindakan | Pesan kepada juri |
|---|---|---|
| 0:00–0:25 | Tampilkan dua versi karya | “Persetujuan lewat chat sering tidak jelas merujuk file yang mana.” |
| 0:25–0:55 | Freelancer unggah logo merah, isi wallet pembayar/penerima serta 0,1 SOL Devnet, lalu buat tautan | “Tagihan ini terikat pada hash versi karya tersebut.” |
| 0:55–1:35 | Klien periksa hash, nominal, penerima dan biaya, lalu pilih Setujui & Bayar di wallet | “Satu tanda tangan mengotorisasi karya dan transfer.” |
| 1:35–2:05 | Buka bukti dan Explorer | “Memo dan transfer SOL ke freelancer ada di signature Devnet yang sama.” |
| 2:05–2:35 | Pilih logo merah lalu logo hijau dari `samples/demo/` | “Logo merah cocok dengan bukti pembayaran. Logo hijau memiliki hash berbeda.” |
| 2:35–3:00 | Tutup dengan manfaat | “Kedua pihak dapat memeriksa versi karya dan pembayaran dengan tautan bukti yang sama.” |

Waktu finality dan kondisi jaringan dapat menambah durasi. Siapkan satu permintaan yang sudah disetujui sebagai contoh cadangan dan sebutkan dengan jujur bahwa itu transaksi sebelumnya. Jika memakai rekaman, beri label rekaman; jangan menyajikannya sebagai transaksi langsung.

### 8.3 Jawaban untuk pertanyaan juri

**Mengapa menggunakan Solana?**  
Karena tujuan produk adalah menyediakan catatan persetujuan wallet yang dapat diperiksa melalui transaksi di luar database Sepakat. File tetap disimpan oleh aplikasi; hash dan persetujuan dicatat melalui Memo. MVP ini menunjukkan fungsi pembuktian tersebut pada Devnet.

**Mengapa tidak cukup database biasa?**  
Database cukup untuk menyimpan alur kerja. Catatan transaksi menambah rujukan eksternal untuk mengecek apa yang ditandatangani wallet. Metadata, akses file, dan pengalaman pengguna tetap ditangani aplikasi.

**Apakah semua data berada di blockchain?**  
Tidak. File ada di storage privat. Memo hanya berisi penanda aplikasi, aksi, ID permintaan, dan hash file. Wallet dan signature dapat terlihat di transaksi.

**Apakah klien harus memiliki aset kripto sungguhan?**  
Pada demo ini klien memakai wallet dan SOL Devnet. Pengalaman onboarding dan sponsorship biaya dapat dievaluasi setelah MVP; keduanya belum diimplementasikan di sprint ini.

**Apakah ini membuktikan hak cipta atau menjamin penyelesaian sengketa?**  
Yang ditunjukkan prototipe adalah hubungan antara wallet, aksi persetujuan, dan byte file. Penetapan identitas, kepemilikan karya, serta isi perjanjian berada di luar bukti teknis MVP.

### 8.4 Materi submission yang disiapkan

Siapkan URL aplikasi, repository yang dapat diakses sesuai ketentuan panitia, README setup, ringkasan masalah/solusi, daftar anggota dan kontribusi, video demo, serta penjelasan penggunaan Solana. Daftar ini adalah paket kerja yang disarankan; cocokkan format wajib, durasi video, dan akses repository dengan portal resmi peserta.

README minimal menjelaskan env yang dibutuhkan, cara menjalankan, cluster Devnet, format memo, alur demo, batas fitur, dan kondisi pengujian. Jangan menyertakan password akun tim, seed phrase, atau secret key. Jika juri membutuhkan akun, gunakan akun demo khusus melalui mekanisme yang diminta panitia.

## 9. Checklist selesai

- [ ] Scope tetap satu file, satu klien, satu persetujuan per permintaan.
- [ ] Akun freelancer dapat login dan membuat permintaan.
- [ ] Server menghitung hash sendiri dari file asli.
- [ ] Review file memerlukan token undangan yang valid.
- [ ] Preview memakai byte file yang hash-nya sudah diperiksa.
- [ ] Wallet tujuan diperiksa di UI dan pada bukti transaksi.
- [ ] Memo mengikat aksi, UUID permintaan, dan hash file.
- [ ] Status approved hanya ditulis setelah pemeriksaan backend.
- [ ] Retry dan klik ganda tidak menimpa bukti atau membuat duplikasi record.
- [ ] Bukti publik tidak membocorkan token/file privat.
- [ ] Verifikasi file lokal menghasilkan match/mismatch yang benar.
- [ ] RPC gagal menampilkan status belum dapat diverifikasi.
- [ ] Web dideploy dan alur utama diuji dari perangkat berbeda.
- [ ] README, video, tautan demo, dan materi submission siap.
- [ ] Jam submission resmi sudah dikonversi ke WIB dan buffer disisihkan.

**Pekerjaan pertama untuk tim:** buat proyek dan env, siapkan dua file contoh, buktikan hash server/browser sama, lalu kirim satu Memo percobaan di Devnet. Setelah empat hal itu berhasil, sambungkan alur produk mengikuti langkah 8–13.

## 10. Referensi resmi

Referensi diperiksa pada 27 November 2026. Pilihan scope, desain API, format memo, dan jadwal kerja merupakan rancangan untuk Sepakat; bukan ketentuan dari dokumentasi platform.

| Kode | Referensi | Digunakan untuk |
|---|---|---|
| S1 | [Dev3pack Global Hackathon](https://hack.dev3pack.xyz/) | Tanggal acara 27–29 November 2026 |
| S2 | [Next.js — Installation](https://nextjs.org/docs/app/getting-started/installation) | Pembuatan proyek dan prasyarat |
| S3 | [Solana — Connect Wallet with React](https://solana.com/developers/cookbook/wallets/connect-wallet-react) | Wallet Adapter, Wallet Standard, dan kompatibilitas SDK 1.x |
| S4 | [Solana — Clusters and Public RPC Endpoints](https://solana.com/developers/docs/references/clusters) | Devnet, faucet, pembatasan endpoint, dan kemungkinan reset |
| S5 | [Solana Program — Memo](https://www.solana-program.com/docs/memo) | Program ID dan pemeriksaan signer pada Memo |
| S6 | [MDN — SubtleCrypto.digest](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest) | SHA-256 di browser dan secure context |
| S7 | [Supabase — API Keys](https://supabase.com/docs/guides/getting-started/api-keys) | Publishable/secret key dan pemisahan akses |
| S8 | [Supabase — getUser](https://supabase.com/docs/reference/javascript/auth-getuser) | Verifikasi access token pada server |
| S9 | [Supabase — Serving Assets](https://supabase.com/docs/guides/storage/serving/downloads) | Bucket privat dan signed URL |
| S10 | [Next.js — Route Handlers](https://nextjs.org/docs/app/api-reference/file-conventions/route) | Handler API dan parameter dinamis |
| S11 | [Solana — getTransaction](https://solana.com/developers/docs/rpc/http/gettransaction) | Data transaksi, signer, status, dan hasil null |
| S12 | [Vercel — Function Payload Limits](https://vercel.com/docs/errors/function_payload_too_large) | Pertimbangan batas ukuran upload |

### Catatan validasi panduan

Pada penyusunan panduan, struktur Markdown dan tautan daftar isi diperiksa. Fungsi SHA-256 diuji dengan nilai pembanding yang diketahui, file bernama berbeda dengan isi sama, serta perubahan isi. Format memo dan 12 skenario validator menggunakan respons RPC simulasi juga diperiksa; seluruh pemeriksaan tersebut lolos.

Contoh kode perlu diintegrasikan dengan komponen dan endpoint pada langkah yang sesuai. Instalasi dependency lengkap, build aplikasi, Supabase, dan transaksi wallet nyata belum dijalankan untuk panduan ini. Pengujian akhir harus dilakukan pada proyek dan deployment tim.
