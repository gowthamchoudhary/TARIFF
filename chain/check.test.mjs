import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Keypair, PublicKey } from "@solana/web3.js";
import { checkIncrement, counterClient, waitFor } from "./check.mjs";

const idl = JSON.parse(readFileSync("example-idl.json"));
const wallet = Keypair.generate();
const validator = new PublicKey("MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57");
const client = counterClient(idl, { wallet }, validator);

for (const name of ["initialize", "delegate", "increment"]) {
  test(name + " builds and signs offline", async () => {
    const tx = await client[name]();
    const [ix] = tx.instructions;
    assert.equal(ix.programId.toBase58(), idl.address);
    assert.deepEqual([...ix.data], idl.instructions.find(i => i.name === name).discriminator);
    assert.ok(ix.keys.some(k => k.isWritable && k.pubkey.equals(client.counter)));
    if (name === "delegate") assert.ok(ix.keys.at(-1).pubkey.equals(validator));
    tx.recentBlockhash = PublicKey.default.toBase58();
    tx.feePayer = wallet.publicKey;
    tx.sign(wallet);
    assert.ok(tx.verifySignatures());
  });
}

test("decode counter account", () => {
  const data = Buffer.alloc(16);
  data.set(idl.accounts[0].discriminator);
  data.writeBigUInt64LE(999n, 8);
  assert.equal(client.decode(data), 999n);
});

for (const [before, after] of [[0n, 1n], [1000n, 0n]]) {
  test("verify update from " + before, async () => {
    let value = before;
    assert.deepEqual(await checkIncrement(() => value, () => { value = after; }), { before, after });
  });
}

test("stale reads time out", async () => {
  await assert.rejects(waitFor(() => 4n, n => n === 5n, "count", 1), /Timed out/);
});
