import { Connection, PublicKey } from "@solana/web3.js";
import type { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { ed25519 } from "@noble/curves/ed25519";
import bs58 from "bs58";
import idl from "./idl.json";
import { names } from "./game";

export async function authenticate(wallet: PhantomWalletAdapter) {
  const pk = wallet.publicKey;
  if (!pk) throw Error("Connect Phantom first.");
  const challenge = new TextEncoder().encode(
    [
      location.origin,
      "Sign in to TARRRIF on Solana Devnet",
      "View your matches. This does not authorize transactions.",
      pk.toBase58(),
      crypto.randomUUID(),
      new Date().toISOString(),
    ].join("\n"),
  );
  const sig = await wallet.signMessage(challenge);
  if (
    !wallet.publicKey?.equals(pk) ||
    !ed25519.verify(sig, challenge, pk.toBytes())
  )
    throw Error("Wallet changed. Sign in again.");
  return pk;
}
export type RecordRow = {
  room: string;
  alias: string;
  nation: string;
  phase: number;
  round: number;
};
const program = new PublicKey(idl.address);
async function matches(url: string, owner: PublicKey) {
  const rpc = new Connection(url, {
    commitment: "confirmed",
    disableRetryOnRateLimit: true,
  });
  const seats = await rpc.getProgramAccounts(program, {
    filters: [
      {
        memcmp: {
          offset: 0,
          bytes: bs58.encode(
            Uint8Array.from(
              idl.accounts.find((a) => a.name === "Nation")!.discriminator,
            ),
          ),
        },
      },
      { memcmp: { offset: 40, bytes: owner.toBase58() } },
    ],
  });
  const results: RecordRow[] = [];
  for (let i = 0; i < seats.length; i += 50) {
    const batch = seats.slice(i, i + 50);
    const games = await rpc.getMultipleAccountsInfo(
      batch.map(({ account }) => new PublicKey(account.data.subarray(8, 40))),
    );
    games.forEach((game, j) => {
      if (!game?.owner.equals(program)) return;
      const data = batch[j].account.data;
      const host = new PublicKey(game.data.subarray(8, 40));
      const address = (index: number) =>
        PublicKey.findProgramAddressSync(
          [host.toBytes(), Uint8Array.of(index)],
          program,
        )[0];
      if (
        !address(8).equals(new PublicKey(data.subarray(8, 40))) ||
        !address(data[72]).equals(batch[j].pubkey)
      )
        return;
      results.push({
        room: host.toBase58(),
        alias: data
          .subarray(141, 141 + data.readUInt32LE(137))
          .toString("utf8"),
        nation: names[data[72]],
        round: game.data[40],
        phase: game.data[41],
      });
    });
  }
  return results;
}
export async function historyFor(pk: PublicKey) {
  const parts = await Promise.allSettled(
    ["https://api.devnet.solana.com", "https://devnet-as.magicblock.app/"].map(
      (url) => matches(url, pk),
    ),
  );
  const rows = new Map<string, RecordRow>();
  for (const p of parts)
    if (p.status === "fulfilled")
      for (const row of p.value) rows.set(row.room, row);
  return {
    rows: [...rows.values()].sort((a, b) => a.phase - b.phase),
    partial: parts.some((p) => p.status === "rejected"),
  };
}
