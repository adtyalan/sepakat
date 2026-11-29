# Cara kerja Sepakat

Sepakat menghubungkan hash karya privat, persetujuan wallet klien dan pembayaran kepada freelancer. Aplikasi memakai Next.js App Router, Supabase Auth/Storage/PostgreSQL, Wallet Standard dan Solana Devnet.

## Dari unggah hingga bukti

1. `POST /api/requests` memverifikasi sesi freelancer, memeriksa format dan ukuran file, menghitung SHA-256, mengunggah byte asli ke bucket privat dan menyimpan ketentuan. Browser memperoleh token undangan satu kali. Database menyimpan hash token.
2. `GET /api/requests/[id]` memeriksa token dari header `X-Review-Token`. Klien mendapat metadata, ketentuan, referensi percobaan aktif, dan signed URL lima menit. Browser memeriksa hash file sebelum mengaktifkan persetujuan.
3. `POST /api/requests/[id]/attempt` memeriksa Devnet, saldo dan perkiraan biaya. Fungsi SQL mengunci invoice saat memilih atau membuat percobaan. Dua tab menggunakan pesan transaksi yang sama.
4. Dengan persetujuan pengguna, wallet klien menandatangani pesan. `PUT /attempt` mencocokkan digest dan memvalidasi tanda tangan, menyimpan signature dan byte bertanda tangan, lalu menyiarkannya. Tombol cek status dapat dipakai dari tab lain tanpa membuka Phantom lagi.
5. Server meminta transaksi `finalized`. Untuk v2, signer/pembayar, Memo Program, memo, System Program, instruksi transfer native, sumber, penerima dan jumlah harus sesuai. MVP hanya menerima satu memo dan satu transfer. Status `approved` dan `paid` ditulis dalam transaksi SQL yang sama dengan penyelesaian percobaan.
6. `GET /api/proofs/[id]` membaca record approved dan memeriksa ulang chain. Bukti publik memuat ID, hash, signer, signature, slot, waktu blok jika tersedia, dan pembayaran v2 yang lolos pemeriksaan. File, signed URL, token review dan identitas akun Supabase hanya digunakan pada jalur privat.

## Data dan versi

| Field atau tabel | Peran |
|---|---|
| `owner_id` | UUID akun freelancer di Supabase Auth. |
| `client_wallet` | Alamat wallet klien yang menyetujui dan membayar. |
| `recipient_wallet` | Alamat wallet freelancer penerima SOL Devnet. |
| `amount_lamports` | Bilangan bulat positif, maksimal 9.007.199.254.740.991. API mengirim string desimal. |
| `approval_requests` | File, ketentuan, status dan referensi bukti finalized. Trigger membekukan ketentuan sejak request dibuat. |
| `payment_attempts` | Satu percobaan aktif per request v2. Menyimpan blockhash, slot awal, batas block height, perkiraan fee, digest dan signature. Byte bertanda tangan disimpan selama rekonsiliasi. |

Kedua tabel memakai RLS. Hak tabel serta fungsi pembayaran diberikan kepada role server. Supabase mengetes sesi freelancer melalui Auth. Browser memakai publishable key untuk login.

| Protokol | Memo | Status akhir | Tampilan bukti |
|---|---|---|---|
| v1 | `sepakat:v1:approve:<id>:<sha256>` | `approved / not_required` | Persetujuan saja |
| v2 | `sepakat:v2:approve_pay:<id>:<sha256>` | `approved / paid` | Persetujuan dan transfer SOL terverifikasi |

## Saat pengiriman terputus

`GET /attempt` membaca percobaan yang ada. `POST /finalize` memeriksa signature tersimpan untuk v2. Selama blockhash berlaku dan transaksi belum terlihat, server dapat menyiarkan ulang byte yang sama. Transaksi yang sudah berhasil di chain dapat menyelesaikan pembaruan DB pada pemeriksaan berikutnya.

Percobaan unsigned yang kedaluwarsa dapat diganti. Untuk transaksi bertanda tangan, kegagalan finalized membebaskan percobaan. Jika signature belum ditemukan, server menunggu melewati batas finalisasi dan memeriksa cakupan riwayat wallet sebelum menawarkan transaksi baru. Bila riwayat tidak lengkap, percobaan tetap terkunci untuk pemeriksaan pada RPC Devnet yang menyimpan riwayat. Perlindungan duplikasi ini berlaku pada alur aplikasi. Transfer manual di luar Sepakat mengikuti aturan System Program.

Pada halaman verifikasi, hasil hash selalu merujuk ke pilihan file terbaru. Label kecocokan dengan karya yang dibayar membutuhkan dua hasil sekaligus, yaitu bukti transaksi valid dan hash yang cocok. Untuk menjalankan alurnya, buka [tutorial setup dan demo](SETUP-DEMO.md).
