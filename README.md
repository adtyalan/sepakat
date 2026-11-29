# Sepakat

Freelancer mengunggah karya dan menentukan tagihan. Klien memeriksa file, lalu menyetujui versi tersebut dan membayar satu wallet freelancer dalam satu transaksi SOL Devnet. Siapa pun yang memiliki ID permintaan dapat memeriksa transaksi dan membandingkan file miliknya dengan hash pada bukti.

**Untuk demo pertama, ikuti [Tutorial setup dan demo](docs/SETUP-DEMO.md).** Panduan itu mencakup Supabase Free, dua wallet Phantom, konfigurasi lokal, Vercel, serta urutan rekaman tiga menit.

## Menjalankan aplikasi

Gunakan Node.js 24 LTS dan npm. Jalankan perintah dari direktori yang berisi `package.json`.

```powershell
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Isi kelima variabel sesuai tutorial, siapkan database dan bucket, kemudian jalankan `npm run dev`. Buka [aplikasi lokal](http://localhost:3000).

| Halaman | Kegunaan |
|---|---|
| `/login` → `/new` | Freelancer masuk, mengunggah PNG/JPEG/PDF hingga 3 MiB dan membuat tagihan. |
| `/review/[id]#token=…` | Klien membuka karya privat, memeriksa nominal, penerima dan biaya, lalu menandatangani. |
| `/verify/[id]` | Juri melihat bukti publik dan mencocokkan file secara lokal. |

## Pengujian

```powershell
npm test
npm run lint
npm run typecheck
npm run build
npm run test:ui
```

Tes pertama menjalankan logika transaksi dan migrasi pada PostgreSQL tertanam. Tes UI memakai build produksi, Chrome lokal dan layanan simulasi. Pengujian Devnet dengan Phantom dan Supabase dijelaskan dalam tutorial.

Permintaan v1 menyimpan persetujuan saja. Permintaan v2 menyimpan jumlah dalam lamports dan mengikat pembayaran ke hash karya. Detail transaksi dan pemulihan tersedia di [panduan arsitektur](docs/sepakat-mental-model.md).
