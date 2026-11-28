import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { verifyApproval } from "@/lib/verify-approval";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/requests/[id]/finalize
 * Memvalidasi bukti transaksi on-chain Solana Devnet yang dikirimkan oleh wallet klien.
 * Mengubah status permintaan dari 'pending' menjadi 'approved' setelah transaksi diverifikasi finalized.
 */
export async function POST(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;

    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "ID permintaan tidak valid." },
        { status: 400 }
      );
    }

    // 1. Verifikasi token review
    const token = request.headers.get("x-review-token");
    if (!token || typeof token !== "string" || token.trim().length === 0) {
      return NextResponse.json(
        { error: "Permintaan tidak ditemukan atau token tidak valid." },
        { status: 404 }
      );
    }

    const incomingTokenHash = createHash("sha256")
      .update(token.trim(), "utf8")
      .digest("hex");

    // 2. Ambil record dari database
    const { data: record, error: fetchError } = await supabaseAdmin
      .from("approval_requests")
      .select("id, status, file_sha256, client_wallet, approval_signature, review_token_hash")
      .eq("id", id)
      .maybeSingle();

    if (fetchError || !record || record.review_token_hash !== incomingTokenHash) {
      return NextResponse.json(
        { error: "Permintaan tidak ditemukan atau token tidak valid." },
        { status: 404 }
      );
    }

    // 3. Baca body JSON signature
    const body = await request.json().catch(() => null);
    const signature = body?.signature;
    if (!signature || typeof signature !== "string" || signature.length < 32 || signature.length > 128) {
      return NextResponse.json(
        { error: "Signature transaksi tidak valid." },
        { status: 400 }
      );
    }

    // 4. Idempotensi: jika sudah disetujui sebelumnya
    if (record.status === "approved") {
      if (record.approval_signature === signature) {
        return NextResponse.json({
          status: "approved",
          message: "Permintaan sudah disetujui sebelumnya dengan transaksi ini.",
        });
      }
      return NextResponse.json(
        {
          error: "Permintaan sudah disetujui dengan transaksi yang berbeda.",
          existingSignature: record.approval_signature,
        },
        { status: 409 }
      );
    }

    // 5. Validasi bukti on-chain menggunakan verifyApproval
    const proof = await verifyApproval(signature, {
      id: record.id,
      file_sha256: record.file_sha256,
      client_wallet: record.client_wallet,
    });

    if (proof.kind === "pending") {
      return NextResponse.json(
        { status: "checking", message: "Transaksi belum terlihat finalized di Devnet." },
        { status: 202 }
      );
    }

    if (proof.kind === "unavailable") {
      return NextResponse.json(
        { error: "Solana RPC saat ini belum dapat memastikan transaksi. Silakan coba lagi." },
        { status: 503 }
      );
    }

    if (proof.kind === "invalid") {
      return NextResponse.json(
        { error: `Bukti transaksi tidak valid: ${proof.reason}` },
        { status: 422 }
      );
    }

    // 6. Update bersyarat (WHERE id = id AND status = 'pending')
    const { data: updated, error: updateError } = await supabaseAdmin
      .from("approval_requests")
      .update({
        status: "approved",
        approval_signature: proof.signature,
        approval_slot: proof.slot,
        chain_block_time:
          proof.blockTime === null
            ? null
            : new Date(proof.blockTime * 1000).toISOString(),
        verified_at: new Date().toISOString(),
      })
      .eq("id", record.id)
      .eq("status", "pending")
      .select("id, status, approval_signature")
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { error: `Gagal memperbarui status persetujuan: ${updateError.message}` },
        { status: 500 }
      );
    }

    // Jika record tidak terupdate (misal karena request bersamaan yang baru selesai)
    if (!updated) {
      const { data: current } = await supabaseAdmin
        .from("approval_requests")
        .select("status, approval_signature")
        .eq("id", record.id)
        .maybeSingle();

      if (current?.status === "approved" && current.approval_signature === proof.signature) {
        return NextResponse.json({ status: "approved" });
      }
      return NextResponse.json(
        { error: "Status persetujuan telah berubah." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      status: "approved",
      signature: proof.signature,
      slot: proof.slot,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Kesalahan server";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
