import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { verifyApproval } from "@/lib/verify-approval";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/proofs/[id]
 * Mengambil data bukti publik minimum dari permintaan yang telah disetujui (status = 'approved').
 * Memeriksa ulang validitas transaksi secara langsung ke cluster Solana Devnet.
 * Tidak membocorkan file, signed URL, email pemilik, token review, atau data privat lainnya.
 */
export async function GET(
  _request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;

    // 1. Validasi format UUID
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "Bukti persetujuan tidak ditemukan." },
        { status: 404 }
      );
    }

    // 2. Ambil data approved dari database
    const { data: record, error } = await supabaseAdmin
      .from("approval_requests")
      .select("id, status, file_sha256, client_wallet, approval_signature")
      .eq("id", id)
      .eq("status", "approved")
      .maybeSingle();

    if (error || !record || !record.approval_signature) {
      // 404 generik tanpa memberi tahu apakah ID ada jika statusnya masih pending
      return NextResponse.json(
        { error: "Bukti persetujuan tidak ditemukan atau belum disetujui." },
        { status: 404 }
      );
    }

    // 3. Cek ulang bukti transaksi secara langsung pada Solana RPC
    const proof = await verifyApproval(record.approval_signature, {
      id: record.id,
      file_sha256: record.file_sha256,
      client_wallet: record.client_wallet,
    });

    if (proof.kind === "pending" || proof.kind === "unavailable") {
      return NextResponse.json(
        {
          id: record.id,
          fileSha256: record.file_sha256,
          clientWallet: record.client_wallet,
          signature: record.approval_signature,
          chainStatus: "unavailable",
          message: "Bukti transaksi on-chain sementara belum dapat dipastikan oleh RPC.",
        },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    if (proof.kind === "invalid") {
      return NextResponse.json(
        {
          id: record.id,
          fileSha256: record.file_sha256,
          clientWallet: record.client_wallet,
          signature: record.approval_signature,
          chainStatus: "invalid",
          reason: proof.reason,
        },
        {
          status: 422,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // 4. Balas dengan bukti publik minimum yang valid
    return NextResponse.json(
      {
        id: record.id,
        fileSha256: record.file_sha256,
        clientWallet: record.client_wallet,
        signature: proof.signature,
        slot: proof.slot,
        blockTime: proof.blockTime,
        chainStatus: "valid",
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kendala saat memeriksa bukti persetujuan." },
      { status: 500 }
    );
  }
}
