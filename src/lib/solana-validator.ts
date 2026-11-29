import { PublicKey } from "@solana/web3.js";

/**
 * Memvalidasi apakah alamat string merupakan alamat wallet Solana yang valid.
 * Kriteria MVP:
 * 1. String berupa Base58 yang dapat didecode menjadi PublicKey 32-byte.
 * 2. Berada on-curve (ed25519 curve), sehingga dapat menandatangani transaksi secara langsung (bukan PDA).
 */
export function isValidClientWallet(address: string): boolean {
  if (!address || typeof address !== "string") return false;
  try {
    const pubkey = new PublicKey(address.trim());
    return pubkey.toBase58() === address.trim() && PublicKey.isOnCurve(pubkey.toBytes());
  } catch {
    return false;
  }
}
