import anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { checkIncrement, counterClient, waitFor } from "./check.mjs";

const base = new Connection("https://api.devnet.solana.com", "confirmed");
const er = new Connection("https://devnet-as.magicblock.app/", "processed");
const delegation = new PublicKey("DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh");
const json = path => JSON.parse(readFileSync(path, "utf8"));
if (!process.env.ANCHOR_WALLET) throw Error("Set ANCHOR_WALLET to the local devnet keypair path.");
const idl = json("target/idl/public_counter.json");
if (idl.address === json("example-idl.json").address) throw Error("Sync your program ID and rebuild first.");
const program = new PublicKey(idl.address);
const signer = Keypair.fromSecretKey(Uint8Array.from(json(process.env.ANCHOR_WALLET)));
const provider = new anchor.AnchorProvider(base, new anchor.Wallet(signer), { commitment: "confirmed" });
const response = await fetch(er.rpcEndpoint, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getIdentity" }),
});
const { result: identity } = await response.json();
if (!identity?.identity) throw Error("Missing rollup validator identity.");
const client = counterClient(idl, provider, new PublicKey(identity.identity));
const { counter } = client;
console.log("Program", program.toBase58(), "counter", counter.toBase58(), "validator", identity.identity);
if (!(await base.getAccountInfo(program))?.executable) throw Error("Deploy to devnet first.");

async function submit(connection, tx, label) {
  const rollup = connection === er;
  tx.feePayer = signer.publicKey;
  tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  tx.sign(signer);
  const signature = await connection.sendRawTransaction(tx.serialize(), {
    preflightCommitment: connection.commitment,
    skipPreflight: rollup,
  });
  console.log(label, signature);
  await waitFor(async () => (await connection.getSignatureStatus(signature)).value, status => {
    if (status?.err) throw Error(label + " failed " + JSON.stringify(status.err));
    return status && (rollup || ["confirmed", "finalized"].includes(status.confirmationStatus));
  }, label);
}

const account = await base.getAccountInfo(counter);
if (!account) await submit(base, await client.initialize(), "initialize");
if (!account || account.owner.equals(program)) {
  await submit(base, await client.delegate(), "delegate");
}
if (!(await base.getAccountInfo(counter))?.owner.equals(delegation)) {
  throw Error("Devnet counter is not owned by the delegation program.");
}
const result = await checkIncrement(async () => {
  const current = await er.getAccountInfo(counter);
  if (current?.owner.equals(program)) return client.decode(current.data);
}, async () => submit(er, await client.increment(), "rollup increment"));
console.log("Verified rollup update", result);

