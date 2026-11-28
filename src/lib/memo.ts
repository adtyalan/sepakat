/**
 * Program ID resmi untuk Solana Memo Program v2
 */
export const MEMO_PROGRAM_ID =
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/**
 * Format memo standar Sepakat:
 * sepakat:v1:approve:<request_id>:<file_sha256>
 */
export function approvalMemo(id: string, hash: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
    throw new Error("INVALID_REQUEST_ID");
  }
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("INVALID_HASH");
  return `sepakat:v1:approve:${id}:${hash}`;
}
