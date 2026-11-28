import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/requests/[id]
 * Mengambil detail permintaan karya untuk klien berdasarkan review token.
 * Memeriksa header X-Review-Token yang dikirim dari fragment #token=...
 * Mengembalikan metadata aman dan signed URL sementara (300 detik) untuk mengunduh file asli.
 */
export async function GET(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;

    // 1. Validasi format UUID
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "Permintaan tidak ditemukan atau token tidak valid." },
        { status: 404 }
      );
    }

    // 2. Ambil token review dari header
    const token = request.headers.get("x-review-token");
    if (!token || typeof token !== "string" || token.trim().length === 0) {
      return NextResponse.json(
        { error: "Permintaan tidak ditemukan atau token tidak valid." },
        { status: 404 }
      );
    }

    // 3. Cocokkan hash token kiriman dengan review_token_hash di database
    const incomingTokenHash = createHash("sha256")
      .update(token.trim(), "utf8")
      .digest("hex");

    const { data: record, error } = await supabaseAdmin
      .from("approval_requests")
      .select(
        "id, title, file_name, file_mime, file_size, file_sha256, client_wallet, status, storage_path, review_token_hash"
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !record || record.review_token_hash !== incomingTokenHash) {
      return NextResponse.json(
        { error: "Permintaan tidak ditemukan atau token tidak valid." },
        { status: 404 }
      );
    }

    // 4. Buat Signed URL berdurasi 300 detik untuk mengakses file privat
    const { data: signedData, error: signError } = await supabaseAdmin.storage
      .from("deliverables")
      .createSignedUrl(record.storage_path, 300);

    if (signError || !signedData?.signedUrl) {
      return NextResponse.json(
        { error: "Gagal membuat akses unduh file sementara." },
        { status: 503 }
      );
    }

    // 5. Kembalikan data aman (tanpa membocorkan owner_id, token hash, atau path storage)
    return NextResponse.json(
      {
        id: record.id,
        title: record.title,
        file_name: record.file_name,
        file_mime: record.file_mime,
        file_size: record.file_size,
        file_sha256: record.file_sha256,
        client_wallet: record.client_wallet,
        status: record.status,
        signedUrl: signedData.signedUrl,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses data review." },
      { status: 500 }
    );
  }
}
