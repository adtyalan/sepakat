import { apiError, json, loadReview } from "@/lib/review-server";
import { activeAttempt, publicAttempt } from "@/lib/payment-attempts";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const { storage_path, ...detail } = await loadReview(request, id);
    const { data, error } = await supabaseAdmin.storage.from("deliverables").createSignedUrl(storage_path, 300);
    if (error || !data) throw error;
    const attempt = detail.protocol_version === 2 && detail.status === "pending" ? await activeAttempt(id) : null;
    return json({ ...detail, attempt: publicAttempt(attempt), signedUrl: data.signedUrl });
  } catch (err) {
    return apiError(err);
  }
}
