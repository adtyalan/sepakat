/**
 * Menghitung SHA-256 hash dari Blob/File di lingkungan browser menggunakan Web Crypto API.
 */
export async function sha256File(file: Blob): Promise<string> {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
