import { PublicKey, type Connection } from "@solana/web3.js";

/** Called only after a finalized transaction lookup returned null on a verified Devnet RPC. */
export async function pendingPaymentAction(connection: Connection, signature: string,
  payer: string, firstSlot: number, lastHeight: number) {
  const root = await connection.getEpochInfo("finalized");
  const result = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
  const status = result.value[0];
  if (status) {
    if (status.confirmationStatus === "finalized" && status.err !== null) return "failed";
    return "wait";
  }
  if (root.blockHeight == null || result.context.slot < root.absoluteSlot) return "wait";
  if (root.blockHeight <= lastHeight) return "rebroadcast";
  // Leave time for history indexes to catch up. Require finalized payer history
  // covering the creation slot before retiring a signature after an uncertain send.
  if (root.blockHeight <= lastHeight + 32 || await connection.getFirstAvailableBlock() > firstSlot) {
    return "wait";
  }
  const history = await connection.getSignaturesForAddress(new PublicKey(payer),
    { limit: 1000, minContextSlot: root.absoluteSlot }, "finalized");
  if (history.some(entry => entry.signature === signature)) return "wait";
  return history.some(entry => entry.slot <= firstSlot) ? "expired" : "wait";
}
