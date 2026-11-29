import { activeAttempt, reconcilePayment } from "@/lib/payment-attempts";
import { ApiError, apiError, json, loadReview } from "@/lib/review-server";
import { isSignature } from "@/lib/signature";
import { supabaseAdmin } from "@/lib/supabase-server";
import { verifyApproval } from "@/lib/verify-approval";

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const record = await loadReview(request, id);
    const body = await request.json().catch(() => null);
    const signature = body?.signature;
    if (!isSignature(signature)) throw new ApiError(400, "Signature harus berupa base58 sepanjang 64 byte.");
    if (record.status === "approved") {
      if (record.approval_signature !== signature) throw new ApiError(409, "Permintaan sudah selesai dengan signature lain.");
      return json({ status: "approved", paymentStatus: record.payment_status, signature });
    }
    if (record.protocol_version === 2) {
      const attempt = await activeAttempt(id);
      if (!attempt || attempt.signature !== signature) throw new ApiError(409, "Signature berbeda dari percobaan aktif.");
      const result = await reconcilePayment(record, attempt);
      return json(result, result.status === "checking" ? 202 : 200);
    }

    const proof = await verifyApproval(signature, record);
    if (proof.kind === "pending") return json({ status: "checking", signature }, 202);
    if (proof.kind === "unavailable") throw new ApiError(503, "RPC Devnet belum dapat memeriksa persetujuan.");
    if (proof.kind === "invalid") throw new ApiError(422, "Bukti tidak valid: " + proof.reason);

    const { data, error } = await supabaseAdmin.from("approval_requests").update({
      status: "approved", approval_signature: signature, approval_slot: proof.slot,
      chain_block_time: proof.blockTime === null ? null : new Date(proof.blockTime * 1000).toISOString(),
      verified_at: new Date().toISOString(),
    }).eq("id", id).eq("protocol_version", 1).eq("status", "pending").select("id").maybeSingle();
    if (error) throw error;
    if (!data && (await loadReview(request, id)).approval_signature !== signature) {
      throw new ApiError(409, "Persetujuan sudah berubah.");
    }
    return json({ status: "approved", paymentStatus: "not_required", signature, slot: proof.slot });
  } catch (err) {
    return apiError(err);
  }
}
