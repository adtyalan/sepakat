export const MAX_LAMPORTS = BigInt(Number.MAX_SAFE_INTEGER);
const UNITS = BigInt(1_000_000_000);

/** Accept a plain SOL amount, including the Indonesian decimal separator. */
export function parseSol(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,7})(?:[.,](\d{1,9}))?$/.exec(value.trim());
  if (!match) return null;
  const lamports = BigInt(match[1]) * UNITS + BigInt((match[2] ?? "").padEnd(9, "0"));
  return lamports > 0 && lamports <= MAX_LAMPORTS ? lamports.toString() : null;
}

export function formatSol(lamports: string | number): string {
  const units = BigInt(lamports);
  const fraction = (units % UNITS).toString().padStart(9, "0").replace(/0+$/, "");
  return (units / UNITS).toString() + (fraction ? "," + fraction : "");
}
