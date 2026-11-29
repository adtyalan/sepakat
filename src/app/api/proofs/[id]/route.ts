import { TERMS_COLUMNS, apiError, json } from "@/lib/review-server";
import { REQUEST_ID_PATTERN } from "@/lib/request-id";
import { supabaseAdmin } from "@/lib/supabase-server";
import { serverConnection, verifyApproval } from "@/lib/verify-approval";
import { getFinalizedDevnetTransaction } from "@/lib/network";
import { isSignature } from "@/lib/signature";
import { readTransferReceipt } from "@/lib/transfer-receipt";
import type { ApprovalTerms } from "@/lib/payment";

export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    if (isSignature(id)) {
      const tx = await getFinalizedDevnetTransaction(serverConnection(), id);
      const receipt = readTransferReceipt(id, tx);
      if ("error" in receipt) return json({ error: receipt.error }, receipt.status);
      return json(receipt);
    }
    if (!REQUEST_ID_PATTERN.test(id)) return json({ error: "ID permintaan atau signature tidak valid." }, 404);
    const { data, error } = await supabaseAdmin.from("approval_requests")
      .select(`${TERMS_COLUMNS},approval_signature`).eq("id", id).eq("status", "approved")
      .maybeSingle<ApprovalTerms & { approval_signature: string }>();
    if (error) throw error;
    if (!data) return json({ kind: "unpublished", error: "Belum ada bukti persetujuan publik untuk ID ini." }, 404);
    const proof = await verifyApproval(data.approval_signature, data);
    const base = { id, protocolVersion: data.protocol_version, fileSha256: data.file_sha256,
      clientWallet: data.client_wallet, signature: data.approval_signature };
    const unverified = data.protocol_version === 1 ? "not_required" : "unverified";
    if (proof.kind === "invalid") {
      return json({ ...base, chainStatus: "invalid", paymentStatus: unverified, reason: proof.reason }, 422);
    }
    if (proof.kind !== "valid") {
      return json({ ...base, chainStatus: "unavailable", paymentStatus: unverified,
        message: "RPC belum dapat memastikan bukti di Solana Devnet." });
    }
    const payment = data.protocol_version === 2 ? {
      network: data.payment_network, asset: data.payment_asset,
      amountLamports: data.amount_lamports, recipientWallet: data.recipient_wallet,
    } : null;
    return json({ ...base, chainStatus: "valid", paymentStatus: payment ? "paid" : "not_required",
      payment, slot: proof.slot, blockTime: proof.blockTime });
  } catch (err) {
    return apiError(err);
  }
}
