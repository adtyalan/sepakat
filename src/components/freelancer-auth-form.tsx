"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { useFreelancerSession } from "@/components/freelancer-session";

export default function FreelancerAuthForm({ signup = false }: { signup?: boolean }) {
  const router = useRouter();
  const emailId = useId();
  const passwordId = useId();
  const session = useFreelancerSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [awaitingEmail, setAwaitingEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (session) router.replace("/new");
  }, [router, session]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const credentials = { email: email.trim(), password };
      if (signup) {
        const { data, error } = await supabaseBrowser.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: window.location.origin + "/login" },
        });
        if (error) setErrorMsg("Pendaftaran gagal. " + error.message);
        else if (!data.session) {
          setPassword("");
          setAwaitingEmail(true);
        }
        return;
      }
      const { error } = await supabaseBrowser.auth.signInWithPassword(credentials);

      if (error) {
        setErrorMsg(error.code === "email_not_confirmed"
          ? "Konfirmasi alamat email melalui tautan di kotak masuk, lalu masuk kembali."
          : "Login gagal: periksa email dan kata sandi Anda.");
        return;
      }

    } catch {
      setErrorMsg("Koneksi bermasalah. Silakan coba lagi.");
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
            {signup ? "Daftar Freelancer" : "Masuk Freelancer"}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            {signup ? "Buat akun untuk mengirim karya kepada klien." : "Masuk untuk membuat dan mengelola permintaan persetujuan karya."}
          </p>
        </div>

        {errorMsg && (
          <div role="alert" className="mb-4 p-3 text-sm text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg">
            {errorMsg}
          </div>
        )}

        {awaitingEmail ? <p role="status" className="text-sm">
          Periksa kotak masuk dan folder spam di <strong>{email.trim()}</strong> untuk tautan konfirmasi. Jika sudah punya akun, silakan masuk.
        </p> : <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={emailId} className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Alamat Email
            </label>
            <input
              type="email"
              id={emailId}
              autoComplete="email"
              disabled={loading}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="freelancer@demo.com"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-transparent text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor={passwordId} className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Kata Sandi
            </label>
            <input
              type="password"
              id={passwordId}
              autoComplete={signup ? "new-password" : "current-password"}
              disabled={loading}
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
            {loading ? "Memproses..." : signup ? "Buat Akun" : "Masuk ke Akun"}
          </button>
        </form>}

        <p className="mt-6 text-xs text-center text-neutral-500 dark:text-neutral-500">
          {signup ? "Sudah punya akun? " : "Belum punya akun? "}
          <Link href={signup ? "/login" : "/signup"} className="text-emerald-700 dark:text-emerald-400 underline">
            {signup ? "Masuk" : "Daftar Freelancer"}
          </Link>
        </p>
      </div>
    </main>
  );
}
