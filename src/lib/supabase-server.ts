import "server-only";
import { createClient } from "@supabase/supabase-js";

// Client Supabase dengan hak akses service_role (hanya boleh dijalankan di server)
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

/**
 * Memvalidasi Bearer token pada header Authorization dan mengembalikan objek user.
 * Melempar error 'UNAUTHORIZED' jika token tidak ada atau tidak valid.
 */
export async function requireUser(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new Error("UNAUTHORIZED");

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  return data.user;
}
