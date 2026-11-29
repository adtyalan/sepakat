import type { Connection } from "@solana/web3.js";

export const DEVNET_RPC = "https://api.devnet.solana.com";
export const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

export async function requireDevnet(connection: Pick<Connection, "getGenesisHash">) {
  if ((await connection.getGenesisHash()) !== DEVNET_GENESIS_HASH) {
    throw new Error("RPC harus terhubung ke Solana Devnet.");
  }
}

export async function getFinalizedDevnetTransaction(connection: Connection, signature: string) {
  await requireDevnet(connection);
  return connection.getParsedTransaction(signature, {
    commitment: "finalized", maxSupportedTransactionVersion: 0,
  });
}

export function explorerUrl(signature: string) {
  return "https://explorer.solana.com/tx/" + encodeURIComponent(signature) + "?cluster=devnet";
}
