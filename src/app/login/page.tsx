"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { useFreelancerSession } from "@/components/freelancer-session";

export default function LoginPage() {
  const router = useRouter();
  const session = useFreelancerSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (session) router.replace("/new");
  }, [router, session]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const { error } = await supabaseBrowser.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMsg("Login gagal: periksa email dan kata sandi Anda.");
        return;
      }

    } catch {
      setErrorMsg("Terjadi kendala jaringan saat mencoba masuk.");
    } finally {
      setLoading(false);
    }
  }

  if (session !== null) {
    return <main className="m-auto p-6 text-sm" role="status">
      {session ? "Membuka formulir permintaan…" : "Memeriksa sesi freelancer…"}
    </main>;
  }

  return (
    <main className="flex-1 flex items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950">
      <div className="w-full max-w-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 shadow-sm">
        <div className="mb-6">
          <Link
            href="/"
            className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            ← Kembali ke Beranda
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white mt-2">
            Masuk Freelancer
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Gunakan akun tim Supabase Auth untuk membuat dan mengelola permintaan persetujuan karya.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 text-sm text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Alamat Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="freelancer@demo.com"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-transparent text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Kata Sandi
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-transparent text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          >
            {loading ? "Memproses..." : "Masuk ke Akun"}
          </button>
        </form>

        <p className="mt-6 text-xs text-center text-neutral-500 dark:text-neutral-500">
          Akun dibuat secara terkelola pada dashboard Supabase Auth proyek tim.
        </p>
      </div>
    </main>
  );
}
