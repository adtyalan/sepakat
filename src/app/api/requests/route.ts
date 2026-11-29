import { createHash, randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin, requireUser } from "@/lib/supabase-server";
import { detectAllowedFileType, MAX_FILE_SIZE } from "@/lib/file-type";
import { parseSol } from "@/lib/money";
import { isValidClientWallet } from "@/lib/solana-validator";

/**
 * POST /api/requests
 * Membuat permintaan persetujuan baru oleh freelancer yang sudah login.
 * Mengunggah file ke Supabase Storage (bucket privat deliverables),
 * menghitung hash SHA-256 di server, dan menyimpan record status 'pending'.
 */
export async function POST(request: Request) {
  try {
    // 1. Verifikasi akun freelancer melalui Bearer token
    const user = await requireUser(request);

    // 2. Baca FormData
    const formData = await request.formData();
    const titleRaw = formData.get("title");
    const clientWalletRaw = formData.get("clientWallet");
    const fileRaw = formData.get("file");

    // Validasi judul (1 - 120 karakter)
    if (!titleRaw || typeof titleRaw !== "string") {
      return NextResponse.json(
        { error: "Judul permintaan wajib diisi." },
        { status: 400 }
      );
    }
    const title = titleRaw.trim();
    if (title.length < 1 || title.length > 120) {
      return NextResponse.json(
        { error: "Judul harus berisi antara 1 hingga 120 karakter." },
        { status: 400 }
      );
    }

    // Validasi wallet klien (harus valid on-curve ed25519)
    if (!clientWalletRaw || typeof clientWalletRaw !== "string") {
      return NextResponse.json(
        { error: "Alamat wallet klien wajib diisi." },
        { status: 400 }
      );
    }
    const clientWallet = clientWalletRaw.trim();
    if (!isValidClientWallet(clientWallet)) {
      return NextResponse.json(
        { error: "Alamat wallet klien tidak valid atau bukan alamat on-curve Solana." },
        { status: 400 }
      );
    }

    const recipient = formData.get("recipientWallet");
    if (typeof recipient !== "string" || !isValidClientWallet(recipient) || recipient.trim() === clientWallet) {
      return NextResponse.json({ error: "Isi wallet penerima yang valid dan berbeda dari pembayar." }, { status: 400 });
    }
    const lamports = parseSol(formData.get("amountSol"));
    if (!lamports) {
      return NextResponse.json({ error: "Nominal SOL harus positif, maksimal 9 angka desimal dan dalam batas aplikasi." }, { status: 400 });
    }

    // Validasi file
    if (!fileRaw || !(fileRaw instanceof File)) {
      return NextResponse.json(
        { error: "File karya wajib dilampirkan." },
        { status: 400 }
      );
    }

    if (fileRaw.size <= 0) {
      return NextResponse.json(
        { error: "File tidak boleh kosong." },
        { status: 400 }
      );
    }

    if (fileRaw.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Ukuran file melebihi batas maksimal 3 MiB (3.145.728 byte)." },
        { status: 413 }
      );
    }

    // 3. Baca bytes asli dan deteksi format dari magic bytes
    const bytes = Buffer.from(await fileRaw.arrayBuffer());
    const detectedType = detectAllowedFileType(bytes);
    if (!detectedType) {
      return NextResponse.json(
        { error: "Format file tidak didukung. Harap unggah PNG, JPEG, atau PDF." },
        { status: 400 }
      );
    }

    // 4. Hitung SHA-256 dari byte asli file di server
    const fileSha256 = createHash("sha256").update(bytes).digest("hex");

    // 5. Buat ID permintaan dan token review unik
    const id = randomUUID();
    const reviewToken = randomBytes(32).toString("base64url");
    const reviewTokenHash = createHash("sha256")
      .update(reviewToken, "utf8")
      .digest("hex");
    const storagePath = `${user.id}/${id}/original`;

    // 6. Unggah byte file asli ke Supabase Storage (bucket deliverables privat)
    const { error: uploadError } = await supabaseAdmin.storage
      .from("deliverables")
      .upload(storagePath, bytes, {
        contentType: detectedType.mime,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `Gagal mengunggah file ke storage: ${uploadError.message}` },
        { status: 503 }
      );
    }

    // 7. Simpan record permintaan ke database
    const { error: dbError } = await supabaseAdmin
      .from("approval_requests")
      .insert({
        id,
        owner_id: user.id,
        title,
        client_wallet: clientWallet,
        protocol_version: 2,
        recipient_wallet: recipient.trim(),
        amount_lamports: lamports,
        payment_network: "devnet",
        payment_asset: "SOL",
        payment_status: "pending",
        file_name: fileRaw.name,
        file_mime: detectedType.mime,
        file_size: bytes.length,
        storage_path: storagePath,
        file_sha256: fileSha256,
        review_token_hash: reviewTokenHash,
        status: "pending",
      });

    if (dbError) {
      // Cleanup file yang sudah terunggah jika penyimpanan database gagal
      await supabaseAdmin.storage.from("deliverables").remove([storagePath]);
      return NextResponse.json(
        { error: `Gagal mencatat permintaan: ${dbError.message}` },
        { status: 500 }
      );
    }

    // 8. Sukses — kembalikan ID, token review asli (satu kali), dan hash file
    return NextResponse.json(
      {
        id,
        reviewToken,
        fileSha256,
      },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "TERJADI_KESALAHAN";
    if (message === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Sesi login tidak valid atau telah berakhir." },
        { status: 401 }
      );
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan internal pada server." },
      { status: 500 }
    );
  }
}

/**
 * GET /api/requests
 * Mengambil daftar permintaan yang dimiliki oleh akun freelancer yang sedang login.
 */
export async function GET(request: Request) {
  try {
    const user = await requireUser(request);

    const { data, error } = await supabaseAdmin
      .from("approval_requests")
      .select("id, title, client_wallet, file_name, file_size, file_mime, status, created_at, verified_at, approval_signature, protocol_version, recipient_wallet, amount_lamports::text, payment_network, payment_asset, payment_status")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: `Gagal memuat daftar permintaan: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(data ?? [], {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "TERJADI_KESALAHAN";
    if (message === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Sesi login tidak valid atau telah berakhir." },
        { status: 401 }
      );
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan internal pada server." },
      { status: 500 }
    );
  }
}
