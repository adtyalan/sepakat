# Setup dan demo Sepakat

Hasil yang dituju adalah satu tautan review privat untuk klien dan satu tautan bukti publik untuk juri. Contoh di bawah memakai tagihan **0,1 SOL Devnet**. Siapkan akun Supabase untuk freelancer, wallet klien sebagai pembayar dan wallet freelancer sebagai penerima. Catat alamat publik kedua wallet beserta perannya.

## 1. Buat proyek Supabase bersama

1. Masuk ke dashboard Supabase. Pilih organisasi tim yang memakai paket **Free**, lalu **New project**. Isi nama, misalnya `sepakat-demo`, buat kata sandi database dan simpan di pengelola kata sandi tim. Pilih region yang dekat dengan pengguna demo. Lanjutkan setelah status proyek siap. [Dashboard Supabase](https://supabase.com/dashboard)
2. Pastikan **Data API** aktif dan schema `public` tersedia untuk API di pengaturan proyek. Aplikasi memakai API ini melalui server Next.js. Database password digunakan untuk koneksi PostgreSQL langsung. Aplikasi mengambil kredensial API pada langkah 4.
3. Buka **SQL Editor → New query**. Pilih **satu** file sesuai kondisi database.

| Kondisi | SQL yang dijalankan |
|---|---|
| Proyek baru dengan database kosong | Salin seluruh [supabase/schema.sql](../supabase/schema.sql) ke editor dan klik **Run** sekali. File ini sudah berisi skema v2 lengkap. |
| Proyek tim sudah memiliki `approval_requests` v1 | Buat backup/snapshot sesuai fasilitas akun, kemudian jalankan [migration 002](../supabase/migrations/002_approve_pay.sql) sekali. |
| Sudah memakai v2 | Langsung verifikasi objek di bawah. |

Di SQL Editor, jalankan pemeriksaan berikut. Kedua kolom pada hasil query pertama harus berisi nama tabel. Query kedua menampilkan kolom dan tipe yang dipakai aplikasi.

```sql
select to_regclass('public.approval_requests') as requests,
       to_regclass('public.payment_attempts') as attempts;

select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'approval_requests'
  and column_name in ('protocol_version','recipient_wallet','amount_lamports','payment_status')
order by column_name;
```

## 2. Siapkan bucket privat dan akun demo

1. Masuk ke **Storage → New bucket** dan masukkan nama persis `deliverables`. Biarkan **Public bucket** mati.
2. Aktifkan pembatas ukuran. Masukkan `3145728` bila form memakai byte, atau pilih unit MiB dan isi `3`. Aktifkan pembatas MIME dan masukkan `image/png`, `image/jpeg`, `application/pdf`. Simpan bucket. Jika bucket sudah ada, periksa pengaturannya. [Pengaturan bucket Supabase](https://supabase.com/docs/guides/storage/buckets/creating-buckets)
3. Di **Authentication → Sign In / Providers**, pastikan login **Email** aktif. Kemudian buka **Authentication → Users → Add user → Create new user**, isi `freelancer@demo.com`, buat password demo, centang **Auto Confirm User**, lalu buat akun. Simpan password untuk orang yang melakukan demo freelancer. Konfirmasi hanya akun tersebut. [Manajemen pengguna Supabase](https://supabase.com/docs/guides/auth/users)
4. Periksa hasil di SQL Editor. Baris bucket harus menunjukkan `public = false`, `file_size_limit = 3145728` dan tiga MIME di atas. `email_confirmed_at` harus terisi. Bucket, tabel, dan akun harus berada pada proyek yang sama.

```sql
select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id = 'deliverables';

select email, email_confirmed_at from auth.users
where email = 'freelancer@demo.com';
```

Browser mengakses karya melalui tautan unduh yang berlaku lima menit. Server memakai key privat untuk mengunggah karya dan mengeluarkan tautan sementara. Bucket privat ini tidak memerlukan policy baca publik.

### Aktifkan pendaftaran freelancer dari aplikasi

Akun demo di atas tetap bisa dipakai. Untuk menerima freelancer baru, buka proyek Supabase yang URL-nya sama dengan `NEXT_PUBLIC_SUPABASE_URL` di `.env.local`. Pendaftaran memakai Supabase Auth dan tidak membutuhkan migrasi SQL.

1. Buka **Authentication → Sign In / Providers**. Aktifkan **Allow new users to sign up** dan provider **Email**, lalu simpan. Aktifkan **Confirm email** jika freelancer harus memverifikasi alamatnya sebelum masuk. [Pengaturan Auth Supabase](https://supabase.com/docs/guides/auth/general-configuration)
2. Buka **Authentication → URL Configuration**. Isi **Site URL** dengan `http://localhost:3000` selama pengembangan, kemudian ganti ke domain HTTPS Vercel ketika aplikasi dipublikasikan. Pada **Redirect URLs**, tambahkan `http://localhost:3000/login` dan URL produksi lengkap dengan akhiran `/login`, misalnya `https://nama-aplikasi.vercel.app/login`. Ganti nama domain dan port sesuai alamat yang dipakai, lalu simpan. [Panduan redirect](https://supabase.com/docs/guides/auth/redirect-urls)
3. Jika **Confirm email** aktif dan peserta menggunakan email di luar tim proyek Supabase, buka **Authentication → SMTP Settings**, aktifkan **Custom SMTP**, lalu isi alamat pengirim terverifikasi, nama pengirim, host, port, username, dan password dari penyedia email. Simpan dan gunakan template konfirmasi bawaan Supabase. Pengirim bawaan Supabase membatasi penerima ke anggota tim proyek. [Panduan SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp)
4. Jalankan `npm run dev` dari folder aplikasi. Buka `http://localhost:3000/signup` di jendela privat, masukkan email yang bisa kamu akses dan kata sandi, lalu pilih **Buat Akun**. Jika konfirmasi aktif, buka tautan di email. Aplikasi akan membuka `/login`, memulihkan sesi, lalu mengarahkanmu ke `/new`. Jika konfirmasi dimatikan untuk proyek demo, pendaftaran langsung membuka `/new`.
5. Di **Authentication → Users**, cari email yang baru didaftarkan. Untuk menguji sesi, kembali ke beranda pada browser yang sama dan muat ulang. Email freelancer seharusnya tetap terlihat.

## 3. Siapkan dua wallet dan SOL Devnet

1. Pada browser klien, pasang ekstensi dari halaman unduh resmi Phantom dan buat wallet demo. Pemilik wallet menyimpan recovery phrase secara pribadi. Lakukan hal yang sama untuk wallet penerima, atau gunakan akun kedua di profil browser terpisah. [Unduh Phantom](https://phantom.com/download)
2. Di Phantom, klik avatar → **Settings → Developer Settings → Testnet Mode**, aktifkan, lalu pilih **Solana Devnet**. Periksa banner testnet dan jaringan pilihan sebelum menyalin alamat Solana. Ulangi pada wallet penerima. [Panduan jaringan uji Phantom](https://help.phantom.com/articles/5997313271699)
3. Salin alamat publik klien. Di faucet, pilih **Devnet**, tempel alamat ini, pilih nominal yang tersedia melebihi 0,1 SOL plus biaya jaringan, lalu **Confirm Airdrop**. Tunggu saldo terlihat di Phantom. Salin alamat publik freelancer untuk kolom penerima. Kedua alamat harus berbeda. [Faucet Solana](https://faucet.solana.com/)
4. Klien menghubungkan wallet pembayar saat membuka halaman review. Freelancer cukup login di aplikasi. SOL Devnet merupakan token uji.

## 4. Isi konfigurasi aplikasi lokal

Pada mesin ini direktori aplikasi adalah `D:\WORK\hack\sepakat`. Instal Node.js 24 LTS dengan npm. Di PowerShell jalankan perintah berikut.

```powershell
Set-Location D:\WORK\hack\sepakat
node --version
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Di dashboard proyek Supabase buka **Connect** untuk **Project URL** dan **Settings → API Keys** untuk kedua key. Nama menu dapat muncul sebagai **Project Settings → API**. Isi [contoh konfigurasi](../.env.example) melalui salinannya di `.env.local`. [Jenis API key Supabase](https://supabase.com/docs/guides/getting-started/api-keys)

| Variabel di `.env.local` | Nilai |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL HTTPS, misalnya `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key `sb_publishable_…` atau legacy `anon` |
| `SUPABASE_SECRET_KEY` | Secret key `sb_secret_…` atau legacy `service_role`. Hanya server yang membaca nilai ini. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | `https://api.devnet.solana.com` |
| `SOLANA_RPC_URL` | `https://api.devnet.solana.com` atau RPC Devnet tim yang menyimpan riwayat transaksi |

Masukkan secret langsung ke `.env.local` dan Vercel. Jika operator lain memerlukannya, gunakan pengelola rahasia tim. File `.env.local` diabaikan Git. Alamat database `postgresql://…` dan DB password tidak dipakai di lima variabel ini.

```powershell
npm run dev
```

Buka [localhost:3000/login](http://localhost:3000/login). Masuk menggunakan akun yang dikonfirmasi tadi. Berhasil masuk akan membuka `/new`. Setelah mengubah konfigurasi, hentikan server dengan Ctrl+C dan jalankan lagi. Untuk dua orang di mesin berbeda gunakan domain HTTPS publik pada langkah 6. Alamat `localhost` merujuk ke perangkat masing-masing.

## 5. Jalankan satu putaran demo

1. **Freelancer** membuka `/new`, mengisi judul, wallet klien, wallet penerima, dan nominal `0,1`. Unggah [logo disetujui](../samples/demo/logo-disetujui.png). Baca ulang ringkasan, buat tautan dan simpan ID serta tautan lengkap dengan `#token=…`.
2. **Klien** membuka tautan lengkap di browser Phantom. Periksa gambar, status hash file dan kedua alamat. Hubungkan wallet pembayar. Klik **Siapkan pembayaran** untuk melihat biaya jaringan terpisah dari tagihan.
3. Setelah versi karya dan tagihan sesuai, centang persetujuan, klik **Setujui & Bayar**, lalu periksa rincian di Phantom dan tanda tangani satu kali. Memo v2 berisi ID dan SHA-256. Instruksi transfer dalam transaksi yang sama mengirim jumlah yang disepakati ke wallet freelancer.
4. Jika status masih menunggu, pilih **Cek status pembayaran**. Tombol ini dapat digunakan setelah reload atau dari tab lain dengan tautan review yang sama. Tunggu **Disetujui & Dibayar**, lalu buka tautan bukti. [Konfirmasi transaksi Solana](https://solana.com/developers/cookbook/transactions/confirmation)
5. **Juri** membuka `/verify/<id>` tanpa login. Periksa signature, slot, nominal, penerima, dan tautan Explorer (Devnet). Pilih file logo disetujui untuk melihat hasil cocok. Pilih [logo diubah](../samples/demo/logo-diubah.png) untuk melihat hasil berbeda. Verifikasi file ini berlangsung di browser. Bagikan tautan `/verify/` kepada juri, simpan undangan privat `/review/` untuk klien.
6. Untuk percobaan berikutnya buat request baru dengan ID baru. Ketentuan dan karya terkunci sejak tautan dibuat.

**Jika SOL sudah terkirim langsung dari Phantom**, salin signature dari riwayat transaksi dan masukkan ke **Cek bukti** di beranda. Kolom yang sama tersedia saat membuka ID yang belum memiliki bukti publik. Tautan `/verify/<signature>` menampilkan pengirim, penerima, nominal dan biaya dari transfer Devnet yang sudah finalized. Pemeriksaan ini hanya membaca blockchain. Persetujuan file tetap diperiksa lewat `/verify/<id>` menggunakan memo yang mengikat versi karya.

## 6. Deploy ke Vercel saat tim siap memublikasikan

1. Jalankan pengujian di bawah dan pastikan database tujuan sudah memiliki skema v2. Setelah tim mengizinkan push, kirim commit aplikasi ke GitHub dan catat branch serta commit yang ingin dipakai.
2. Di Vercel pilih tim → **Add New → Project**, sambungkan akun GitHub yang berhak mengimpor repo, pilih `adtyalan/sepakat`, lalu **Import**. Pilih preset **Next.js**, Node.js **24.x** dan **Root Directory** `.`. Di repo GitHub, `package.json` berada di root. Perintah build adalah `npm run build`. [Impor Git di Vercel](https://vercel.com/docs/git)
3. Di **Environment Variables**, tambahkan kelima nama dan nilai pada langkah 4. Terapkan ke **Production** dan, jika tim juga menguji preview, tambahkan konfigurasi yang cocok ke **Preview**. Simpan `SUPABASE_SECRET_KEY` sebagai variabel server sensitif. [Pengaturan variabel Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables)
4. Klik **Deploy**, tunggu status **Ready**, periksa branch/commit yang ditampilkan. Jika mengubah env setelah build, jalankan **Redeploy**. Ambil domain produksi berformat `https://<nama-proyek>.vercel.app` dari halaman proyek.
5. Di Supabase **Authentication → URL Configuration**, isi **Site URL** dengan domain HTTPS produksi untuk tautan Auth proyek ini. Untuk uji juri, buka domain di jendela privat tanpa login Vercel. Bila muncul gerbang Vercel, periksa **Deployment Protection** dan domain produksi yang dibagikan.
6. Login freelancer di **domain publik** dan ulangi langkah 5 di sana. Undangan yang sebelumnya dibuat di localhost memakai origin lokal. Catat URL demo, ID dan signature yang benar-benar berhasil.

## 7. Tes lokal dan diagnosis

Dari direktori repo jalankan `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` dan `npm run test:ui`. Tes UI memakai Chrome, build yang baru selesai dan port lokal 3179. Untuk Edge yang sudah terpasang di Windows, jalankan `$env:SEPAKAT_BROWSER_CHANNEL = "msedge"` sebelum tes UI. Tes otomatis menggunakan fixture sehingga bisa dijalankan sebelum akun Devnet dan Supabase demo tersedia. Saat menjalankan build, kelima variabel konfigurasi perlu tersedia. Placeholder dalam salinan `.env.example` cukup untuk tes simulasi.

| Gejala | Pemeriksaan atau tindakan |
|---|---|
| Login gagal | Cocokkan URL/key dengan proyek tempat akun dibuat, cek password dan `email_confirmed_at`. |
| Upload gagal | Periksa bucket `deliverables`, tiga MIME, ukuran ≤ 3 MiB, skema v2, dan server key di environment yang aktif. |
| Undangan ditolak atau file kedaluwarsa | Gunakan URL lengkap termasuk fragmen. Reload tautan review untuk meminta signed URL baru. |
| Tombol bayar belum aktif | Tunggu hash cocok, hubungkan wallet pembayar, siapkan transaksi dan centang persetujuan. |
| Saldo kurang | Isi wallet pembayar melalui faucet Devnet. Sisakan dana untuk biaya di atas tagihan. |
| RPC timeout atau 503 | Simpan tautan dan pilih **Cek status pembayaran**. Server bisa menyiarkan ulang byte transaksi yang tersimpan. Jika perlu, gunakan endpoint server Devnet dengan riwayat lengkap. |
| HTTP 202 | Transaksi masih menunggu finalisasi. Cek kembali signature yang sama. |
| HTTP 409 atau 422 | Baca pesan, lalu cek status. Permintaan baru hanya disiapkan setelah percobaan sebelumnya selesai direkonsiliasi atau kedaluwarsa. |
| Bukti on-chain belum pasti, tetapi hash cocok | Yang dapat dipastikan saat itu hanya kecocokan dengan record aplikasi. Periksa kembali setelah RPC pulih. |

Untuk memeriksa saldo dan penerima saat latihan, gunakan Explorer dari tautan di bukti. Server menyimpan satu percobaan pembayaran aktif per tagihan dan memeriksa ulang transaksi finalized. Transfer mandiri yang dibuat pengguna di luar Sepakat tetap mengikuti aturan native transfer Solana.

## 8. Rekaman tiga menit

| Waktu | Layar dan narasi |
|---|---|
| 0:00–0:25 | Tampilkan dua logo. Tanyakan versi yang disetujui klien dan transaksi mana yang membayarnya. |
| 0:25–0:55 | Freelancer mengunggah logo merah, mengisi alamat dan 0,1 SOL Devnet, lalu menyalin undangan. |
| 0:55–1:35 | Klien memeriksa logo/hash, nominal, penerima dan biaya. Tanda tangani **Setujui & Bayar**. |
| 1:35–2:05 | Cek status. Buka bukti dan Explorer, tunjukkan Memo dan transfer pada signature yang sama. |
| 2:05–2:35 | Di halaman bukti, pilih logo merah lalu logo hijau. Tunjukkan dua hasil hash. |
| 2:35–3:00 | Tampilkan tautan bukti publik untuk juri dan simpulkan versi karya serta pembayaran yang dapat diperiksa. |

Sebelum merekam, selesaikan satu transaksi latihan dan simpan ID/tautan bukti cadangan. Jika finality lebih lambat dari durasi rekaman, tampilkan bukti latihan berlabel **transaksi sebelumnya**. Sembunyikan password, key server, recovery phrase dan token undangan dari rekaman yang dipublikasikan.
## File untuk rekaman

| File demo PNG | Ukuran | SHA-256 |
|---|---:|---|
| [Logo merah disetujui](../samples/demo/logo-disetujui.png) | 1.157.841 byte | `48b9823162632a5c5d7bb27bf2f77dc6cac77097d7e4f3f553f439aebebb9d4a` |
| [Revisi hijau](../samples/demo/logo-diubah.png) | 1.319.012 byte | `3fa3bbf1ee00532485aa41b994492a48b8dd457e3fa59dd1e9df75bf74364f80` |

Kedua gambar berukuran 1254 × 1254 piksel dan memenuhi batas unggah 3 MiB. Contoh 1 × 1 piksel di direktori induk `samples/` adalah fixture lama untuk pembandingan hash historis.

<details>
<summary>Asal gambar dan prompt</summary>

Karya contoh dibuat dengan ImageGen bawaan. Prompt pertama menghasilkan logo merah. Prompt kedua menggunakan logo merah sebagai referensi revisi.

1. “Use case: logo-brand. Create one square PNG sample deliverable for a freelancer client review. A single strong, original stylized folded-paper bird emblem in warm vermilion red, centered large on a clean ivory background. Simple sharp silhouettes with one subtle fold. No lettering, border, gradients, labels, external brand marks, or mockup. It should remain legible when shown in a small browser preview.”
2. “Use case: precise-object-edit. The input is the approved client logo, a red origami bird on an ivory background. Produce the revised deliverable by changing the bird's color to deep emerald green. Preserve the exact silhouette, fold shading, proportions, background, crop, and all positioning. No added text or elements.”

</details>
