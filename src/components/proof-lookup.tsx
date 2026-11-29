"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { REQUEST_ID_PATTERN } from "@/lib/request-id";
import { isSignature } from "@/lib/signature";

export function ProofLookup({ transferOnly = false }: { transferOnly?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const label = transferOnly ? "Signature transaksi Devnet" : "ID permintaan atau signature transaksi Devnet";

  function submit(event: FormEvent) {
    event.preventDefault();
    const id = value.trim();
    if (!isSignature(id) && (transferOnly || !REQUEST_ID_PATTERN.test(id))) {
      setError(transferOnly ? "Salin signature lengkap dari rincian transaksi wallet."
        : "Masukkan UUID permintaan atau signature transaksi lengkap.");
      return;
    }
    router.push("/verify/" + encodeURIComponent(id));
  }

  return (
    <form onSubmit={submit} className="space-y-2 text-left">
      <label className="block text-sm font-medium">
        {label}
        <input required autoCapitalize="none" spellCheck={false} value={value}
          onChange={e => { setValue(e.target.value); setError(""); }}
          className="mt-1 w-full rounded-lg border border-neutral-400 bg-transparent px-3 py-2 font-mono text-sm" />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
        {transferOnly ? "Lihat tanda terima transfer" : "Cek bukti"}
      </button>
    </form>
  );
}
