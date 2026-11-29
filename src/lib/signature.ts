import bs58 from "bs58";

export function isSignature(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(value)) return false;
  return bs58.decode(value).length === 64;
}
