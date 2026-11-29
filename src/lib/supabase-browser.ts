import { createClient } from "@supabase/supabase-js";

// Client Supabase untuk browser (digunakan untuk otentikasi Supabase Auth)
export const supabaseBrowser = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  { auth: { persistSession: true, autoRefreshToken: true } }
);
