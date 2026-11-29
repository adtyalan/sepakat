import { ApiError, apiError, json, loadReview } from "@/lib/review-server";
import { activeAttempt, prepareAttempt, publicAttempt, saveSignedAttempt, reconcilePayment } from "@/lib/payment-attempts";
import { paymentTransaction } from "@/lib/payment";

type Context = { params: Promise<{ id: string }> };

async function invoice(request: Request, ctx: Context) {
  const record = await loadReview(request, (await ctx.params).id);
  if (record.protocol_version !== 2) throw new ApiError(409, "Permintaan ini hanya memerlukan persetujuan.");
  return record;
}

export async function GET(request: Request, ctx: Context) {
  try {
    const record = await invoice(request, ctx);
    return json({ status: record.status, signature: record.approval_signature,
      attempt: publicAttempt(await activeAttempt(record.id)) });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(request: Request, ctx: Context) {
  try {
    const record = await invoice(request, ctx);
    if (record.status === "approved") return json({ status: "approved", signature: record.approval_signature });
    const attempt = await prepareAttempt(record);
    const unsignedTransaction = attempt.status === "prepared"
      ? Buffer.from(paymentTransaction(record, attempt.blockhash)
        .serialize({ requireAllSignatures: false })).toString("base64")
      : undefined;
    return json({ status: "pending", attempt: publicAttempt(attempt), unsignedTransaction });
  } catch (err) {
    return apiError(err);
  }
}

export async function PUT(request: Request, ctx: Context) {
  try {
    const record = await invoice(request, ctx);
    if (record.status === "approved") return json({ status: "approved", signature: record.approval_signature });
    const body = await request.json().catch(() => null);
    const attempt = await saveSignedAttempt(record, body?.attemptId, body?.signedTransaction, body?.feeLamports);
    const result = await reconcilePayment(record, attempt);
    return json(result, result.status === "checking" ? 202 : 200);
  } catch (err) {
    return apiError(err);
  }
}
