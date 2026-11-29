import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "./supabase-server.ts";
import type { ApprovalTerms } from "./payment";

import { REQUEST_ID_PATTERN } from "./request-id.ts";
export const TERMS_COLUMNS = "id,client_wallet,file_sha256,protocol_version,payment_network,payment_asset,recipient_wallet,amount_lamports::text" as const;

export type ReviewRecord = ApprovalTerms & {
  status: "pending" | "approved";
  payment_status: "not_required" | "pending" | "paid";
  approval_signature: string | null;
  title: string;
  file_name: string;
  file_size: number;
  file_mime: string;
  storage_path: string;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function apiError(error: unknown) {
  return error instanceof ApiError
    ? json({ error: error.message }, error.status)
    : json({ error: "Layanan sementara tidak tersedia. Coba cek kembali." }, 503);
}

export async function loadReview(request: Request, id: string): Promise<ReviewRecord> {
  const token = request.headers.get("x-review-token")?.trim();
  const missing = new ApiError(404, "Permintaan tidak ditemukan atau token tidak valid.");
  if (!REQUEST_ID_PATTERN.test(id) || !token) throw missing;
  const { data, error } = await supabaseAdmin.from("approval_requests")
    .select(`${TERMS_COLUMNS},title,file_name,file_mime,file_size,storage_path,status,payment_status,approval_signature`)
    .eq("id", id).eq("review_token_hash", createHash("sha256").update(token).digest("hex"))
    .maybeSingle<ReviewRecord>();
  if (error) throw error;
  if (!data) throw missing;
  return data;
}
