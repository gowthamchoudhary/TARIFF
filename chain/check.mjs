import anchor from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { setTimeout as delay } from "node:timers/promises";

export function counterClient(idl, provider, validator) {
  const program = new anchor.Program(idl, provider);
  const [counter] = PublicKey.findProgramAddressSync([Buffer.from("counter")], program.programId);
  const payer = provider.wallet.publicKey;
  return {
    counter,
    decode: data => BigInt(program.coder.accounts.decode("counter", data).count.toString()),
    initialize: () => program.methods.initialize().accounts({ user: payer, counter }).transaction(),
    delegate: () => program.methods.delegate().accounts({ payer, pda: counter })
      .remainingAccounts([{ pubkey: validator, isWritable: false, isSigner: false }]).transaction(),
    increment: () => program.methods.increment().accounts({ counter }).transaction(),
  };
}

export async function waitFor(read, accept, label, attempts = 90) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const value = await read();
    if (accept(value)) return value;
    if (attempt + 1 < attempts) await delay(1000);
  }
  throw new Error("Timed out waiting for " + label);
}

export async function checkIncrement(read, send) {
  const before = await waitFor(read, n => n != null, "delegated counter");
  const expected = before >= 1000n ? 0n : before + 1n;
  await send();
  const after = await waitFor(read, n => n === expected, "rollup count " + expected);
  return { before, after };
}
