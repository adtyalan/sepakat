import { REQUEST_ID_PATTERN } from "./request-id.ts";

/**
 * Program ID resmi untuk Solana Memo Program v2
 */
export const MEMO_PROGRAM_ID =
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/**
 * Format memo standar Sepakat:
 * sepakat:v1:approve:<request_id>:<file_sha256>
 */
export function approvalMemo(id: string, hash: string, version: 1 | 2 = 1): string {
  if (!REQUEST_ID_PATTERN.test(id)) {
    throw new Error("INVALID_REQUEST_ID");
  }
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("INVALID_HASH");
  const action = version === 2 ? "v2:approve_pay" : "v1:approve";
  return `sepakat:${action}:${id}:${hash}`;
}
