import { threat } from "./modes";
import {
  Connection,
  PublicKey,
  Keypair,
  Transaction,
  TransactionInstruction,
  SYSVAR_CLOCK_PUBKEY,
} from "@solana/web3.js";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { Buffer } from "buffer";
import idl from "./idl.json";
import { type GameClient, type Command, type Snapshot, names } from "./game";

if (typeof window !== "undefined") globalThis.Buffer ??= Buffer;
const rpc = "https://devnet-as.magicblock.app/";
const program = new PublicKey(idl.address);
const admin = new PublicKey(
  process.env.NEXT_PUBLIC_KEEPER ||
    "A2qZZrVgkaBtYWfWBf8Qjrhd6b1sv43BXcbRJERXyLpg",
);
const directory = PublicKey.findProgramAddressSync(
  [Buffer.from("lobby"), admin.toBuffer()],
  program,
)[0];
const suffix = "?cluster=custom&customUrl=" + encodeURIComponent(rpc);
const explorer = "https://explorer.solana.com/";
export const txLink = (sig: string) => explorer + "tx/" + sig + suffix;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function u32(v: number) {
  if (!Number.isSafeInteger(v) || v < 1 || v > 4294967295)
    throw Error("Enter a positive whole number");
  const b = Buffer.alloc(4);
  b.writeUInt32LE(v);
  return [...b];
}
export async function lookup(current = false) {
  const params = new URLSearchParams(location.search);
  const query = params.get("room") || params.get("host");
  if (!current && query) return new PublicKey(query);
  const c = new Connection("https://api.devnet.solana.com", "confirmed");
  const row = await c.getAccountInfo(directory);
  if (!row?.owner.equals(program))
    throw Error("No published lobby. Ask the host to start the keeper.");
  return new PublicKey(row.data.subarray(8, 40));
}
export class LiveGameClient implements GameClient {
  readonly connection = new Connection(rpc, "confirmed");
  readonly wallet = new PhantomWalletAdapter();
  readonly addresses: PublicKey[];
  readonly gameLink: string;
  private state!: Snapshot;
  private session?: Keypair;
  private listeners = new Set<() => void>();
  private subscriptions: number[] = [];
  private interval?: number;
  private clock?: number;
  private busy?: Promise<void>;
  private again = false;
  private stopped = false;
  private syncedAt = 0;
  private deadline = 0;
  private key = "";
  private claimed = -1;
  private lastGood = 0;
  private chainTime = 0;
  private lastTick = 0;
  private wsCount = 0;
  private seq = 0;
  constructor(
    readonly host: PublicKey,
    readonly watch = false,
  ) {
    this.addresses = Array.from(
      { length: 10 },
      (_, i) =>
        PublicKey.findProgramAddressSync(
          [host.toBytes(), new Uint8Array([i])],
          program,
        )[0],
    );
    this.gameLink = explorer + "address/" + this.addresses[8] + suffix;
  }
  getSnapshot = () => this.state;
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };
  private publish(p: Partial<Snapshot>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((f) => f());
  }
  private get tokenSlot() {
    return "tarrrif:session:" + this.host.toBase58();
  }
  async restore() {
    if (this.watch || !sessionStorage.getItem("tarrrif:owner:" + this.host))
      return;
    try {
      await this.wallet.autoConnect();
      if (this.wallet.publicKey) await this.connect();
    } catch {
      /* An untrusted browser can reconnect explicitly. */
    }
  }
  async init() {
    await this.refresh();
    if (this.stopped) return;
    this.subscriptions = this.addresses.map((a) =>
      this.connection.onAccountChange(
        a,
        () => {
          this.wsCount++;
          void this.sync();
        },
        "confirmed",
      ),
    );
    this.interval = window.setInterval(() => this.sync(), 4000);
    this.clock = window.setInterval(() => {
      const s = this.state;
      if (s.phase === 1 || s.phase === 2) {
        const remaining = Math.max(
          0,
          this.deadline -
            Math.floor((performance.now() - this.syncedAt) / 1000),
        );
        const time = s.phase === 1 ? 60 + remaining : remaining;
        const stuck = performance.now() - this.syncedAt > 15000 || !!s.stuck;
        if (s.time !== time || stuck !== s.stuck) this.publish({ time, stuck });
      }
    }, 300);
    this.wallet.on("disconnect", this.disconnected);
    this.wallet.on("connect", this.changed);
  }
  private disconnected = () => {
    sessionStorage.removeItem(this.tokenSlot);
    sessionStorage.removeItem("tarrrif:owner:" + this.host);
    this.session = undefined;
    this.key = "";
    this.claimed = -1;
    this.publish({ connected: false, playing: false });
  };
  private changed = (pk: PublicKey) => {
    if (this.key && this.key !== pk.toBase58()) this.disconnected();
  };
  dispose() {
    this.stopped = true;
    clearInterval(this.interval);
    clearInterval(this.clock);
    this.subscriptions.forEach(
      (i) => void this.connection.removeAccountChangeListener(i),
    );
    this.wallet.off("disconnect", this.disconnected);
    this.wallet.off("connect", this.changed);
    this.session = undefined;
  }
  private async sync() {
    try {
      await this.refresh();
    } catch {
      if (Date.now() - this.lastGood > 9000) this.publish({ stale: true });
    }
  }
  async refresh() {
    if (this.busy) {
      this.again = true;
      return this.busy;
    }
    this.busy = (async () => {
      do {
        this.again = false;
        await this.load();
      } while (this.again && !this.stopped);
    })();
    try {
      await this.busy;
    } finally {
      this.busy = undefined;
    }
  }
  private async load() {
    const rows = await this.connection.getMultipleAccountsInfo([
      ...this.addresses,
      SYSVAR_CLOCK_PUBKEY,
    ]);
    if (
      rows.slice(0, 10).some((a) => !a?.owner.equals(program)) ||
      !rows[10] ||
      rows[8]!.data.length < 193
    )
      throw Error("Waiting for the match to be delegated");
    const game = Buffer.from(rows[8]!.data),
      market = Buffer.from(rows[9]!.data);
    const phase = game[41],
      round = game[40],
      total = game[193] || 3,
      difficulty = game[193] ? game[194] : 1,
      now = Number(Buffer.from(rows[10].data).readBigInt64LE(32));
    const end = Number(game.readBigInt64LE(42)),
      results = Number(game.readBigInt64LE(50));
    const prices = Array.from({ length: 4 }, (_, i) =>
      market.readUInt16LE(40 + i * 2),
    );
    const n = rows.slice(0, 8).map((row, i) => {
      const d = Buffer.from(row!.data);
      if (
        d[72] !== i ||
        !new PublicKey(d.subarray(8, 40)).equals(this.addresses[8])
      )
        throw Error("Wrong match account");
      const size = d.readUInt32LE(137),
        owner = new PublicKey(d.subarray(40, 72));
      const offers = Array.from({ length: 3 }, (_, slot) => {
        const offset = 81 + 9 * slot;
        return {
          slot,
          g: d[offset],
          q: d.readUInt32LE(offset + 1),
          p: d.readUInt32LE(offset + 5),
        };
      }).filter((o) => o.q);
      return {
        owner: owner.toBase58(),
        bot: owner.equals(PublicKey.default),
        alias: d.subarray(141, 141 + size).toString("utf8"),
        cash: Number(d.readBigUInt64LE(108)),
        stock: prices.map((_, j) => d.readUInt32LE(116 + 4 * j)),
        lv: [...d.subarray(134, 137)],
        pop: d.readUInt16LE(132),
        tariffs: [...d.subarray(73, 81)],
        offers,
        session: new PublicKey(d.subarray(141 + size, 173 + size)).toBase58(),
        expires: Number(d.readBigInt64LE(173 + size)),
      };
    });
    const pairs: number[][] = [];
    if (round > 1 && threat(round, total, difficulty).war)
      for (let i = 0; i < 8; i++) {
        const j = game[92 + 8 * ((round - 2) % 2) + i];
        if (j < 8 && j > i) pairs.push([i, j]);
      }
    this.claimed = n.findIndex((a) => a.owner === this.key);
    const me = Math.max(0, this.claimed),
      mine = n[me];
    const playing =
      this.claimed >= 0 &&
      !!this.session &&
      mine.session === this.session.publicKey.toBase58() &&
      mine.expires > now;
    if (phase === 3 && !this.watch) sessionStorage.removeItem(this.tokenSlot);
    const old = this.state;
    this.deadline = Math.max(0, (phase === 1 ? end : results) - now);
    this.syncedAt = performance.now();
    this.lastGood = Date.now();
    if (this.chainTime !== now) {
      this.chainTime = now;
      this.lastTick = this.lastGood;
    }
    const time =
      phase === 1 ? 60 + this.deadline : phase === 2 ? this.deadline : 0;
    const delta = prices.map((p, i) =>
      !old ? 0 : p === old.prices[i] ? old.delta[i] : p - old.prices[i],
    );
    const damage =
      phase >= 2 ? n.map((_, i) => game.readUInt16LE(177 + i * 2)) : undefined;
    const scores =
      phase === 3
        ? n.map((_, i) => Number(game.readBigUInt64LE(108 + 8 * i)))
        : undefined;
    this.publish({
      live: true,
      n,
      me,
      round,
      total,
      difficulty,
      phase,
      time,
      prices,
      delta,
      pairs,
      damage,
      scores,
      winner: phase === 3 ? game[172] : null,
      connected: !!this.key,
      playing,
      stale: false,
      stuck:
        ((phase === 1 || phase === 2) &&
          this.lastGood - this.lastTick > 20000) ||
        (phase === 1 && now > end + 15) ||
        (phase === 2 && now > results + 20),
      ws: this.wsCount,
      tradeSeconds: game.readUInt16LE(173),
      resultSeconds: game.readUInt16LE(175),
    });
  }
  private ix(
    name: string,
    accounts: Record<string, PublicKey>,
    bytes: number[],
  ) {
    const def = idl.instructions.find((x) => x.name === name)!;
    const keys = def.accounts.map(
      (a: { name: string; signer?: boolean; writable?: boolean }) => ({
        pubkey: accounts[a.name],
        isSigner: !!a.signer,
        isWritable: !!a.writable,
      }),
    );
    return new TransactionInstruction({
      programId: program,
      keys,
      data: Buffer.from([...def.discriminator, ...bytes]),
    });
  }
  private async send(
    ix: TransactionInstruction | TransactionInstruction[],
    owner = false,
  ) {
    if (this.watch) throw Error("Spectator mode is read-only");
    const key = owner ? this.wallet.publicKey : this.session?.publicKey;
    if (!key) throw Error("Reconnect Phantom");
    let tx = new Transaction({
      feePayer: key,
      recentBlockhash: (await this.connection.getLatestBlockhash()).blockhash,
    }).add(...(Array.isArray(ix) ? ix : [ix]));
    if (owner) tx = await this.wallet.signTransaction(tx);
    else tx.sign(this.session!);
    const sig = await this.connection.sendRawTransaction(tx.serialize());
    this.publish({ transaction: sig });
    for (let i = 0; i < 40; i++) {
      const { value } = await this.connection.getSignatureStatus(sig);
      if (value?.err) {
        await this.refresh();
        throw Error(
          "Action rejected. Check the transaction and current values.",
        );
      }
      if (value && value.confirmationStatus !== "processed") {
        await this.refresh();
        return sig;
      }
      await wait(400);
    }
    throw Error("Confirmation pending. Check Explorer before retrying.");
  }
  async trophy() {
    const token = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
    const mint = await PublicKey.createWithSeed(
      admin,
      this.addresses[8].toBase58().slice(0, 32),
      token,
    );
    const row = await new Connection(
      "https://api.devnet.solana.com",
      "confirmed",
    ).getAccountInfo(mint);
    if (
      row?.owner.equals(token) &&
      row.data.readUInt32LE(0) === 0 &&
      row.data.readBigUInt64LE(36) === BigInt(1) &&
      row.data[44] === 0
    )
      return explorer + "address/" + mint + "?cluster=devnet";
  }
  async walletCheck() {
    const wallet = (
      window as unknown as {
        phantom?: { solana?: { network?: string; chainId?: string } };
      }
    ).phantom?.solana;
    const network = wallet?.network ?? wallet?.chainId;
    if (
      typeof network === "string" &&
      /mainnet|testnet|localnet/i.test(network)
    )
      throw Error(
        "Wrong network. Switch Phantom to Solana Devnet and reconnect.",
      );
    const key = this.wallet.publicKey;
    if (!key) throw Error("Connect Phantom first.");
    const balance = await new Connection(
      "https://api.devnet.solana.com",
      "confirmed",
    )
      .getBalance(key)
      .catch(() => null);
    return balance === 0
      ? "No devnet SOL. Request free SOL at the faucet. Sponsored rollup play may still work."
      : balance === null
        ? "Could not check devnet balance. Verify Phantom is on Devnet."
        : "";
  }
  async connect() {
    if (this.watch) throw Error("Spectator mode is read-only");
    if (this.wallet.readyState === "NotDetected")
      throw Error("Install Phantom or open this page in the Phantom browser.");
    await this.wallet.connect();
    this.key = this.wallet.publicKey!.toBase58();
    const cached = sessionStorage.getItem(this.tokenSlot);
    if (cached) {
      try {
        const { owner, bytes } = JSON.parse(cached);
        if (owner === this.key)
          this.session = Keypair.fromSecretKey(Uint8Array.from(bytes));
      } catch {
        sessionStorage.removeItem(this.tokenSlot);
      }
    }
    await this.refresh();
    if (!this.state.playing) {
      this.session = undefined;
      sessionStorage.removeItem(this.tokenSlot);
    }
  }
  async claim(id: number, alias: string) {
    const player = this.wallet.publicKey;
    if (!player || player.toBase58() !== this.key)
      throw Error("Connect Phantom first");
    const next = Keypair.generate(),
      game = this.addresses[8];
    if (this.claimed >= 0) {
      await this.send(
        this.ix(
          "session",
          { owner: player, nation: this.addresses[this.claimed] },
          [...next.publicKey.toBytes()],
        ),
        true,
      );
    } else {
      const a = Buffer.from(alias.trim());
      if (!a.length || a.length > 32)
        throw Error("Alias must be 1 to 32 bytes");
      if (this.state.phase !== 0 || !this.state.n[id]?.bot)
        throw Error("Choose a free nation");
      const seats = Object.fromEntries(
        this.addresses.slice(0, 8).map((p, i) => ["n" + i, p]),
      );
      await this.send(
        this.ix("claim", { player, game, ...seats }, [
          id,
          ...u32(a.length),
          ...a,
          ...next.publicKey.toBytes(),
        ]),
        true,
      );
    }
    this.session = next;
    sessionStorage.setItem("tarrrif:owner:" + this.host, this.key);
    sessionStorage.setItem(
      this.tokenSlot,
      JSON.stringify({ owner: this.key, bytes: Array.from(next.secretKey) }),
    );
    localStorage.setItem("tarrrif:last-room", this.host.toBase58());
    await this.refresh();
  }
  async revoke() {
    if (this.claimed >= 0 && this.session && this.wallet.publicKey)
      await this.send(
        this.ix(
          "session",
          {
            owner: this.wallet.publicKey,
            nation: this.addresses[this.claimed],
          },
          Array(32).fill(0),
        ),
        true,
      );
    this.disconnected();
    await this.wallet.disconnect();
  }
  async act(c: Command) {
    const s = this.state;
    if (!s.playing || !this.session || s.stale || s.phase !== 1 || s.time <= 60)
      throw Error("Trading unavailable");
    const { kind, g, q, p, rate, rival, slot } = c;
    const ac = {
      game: this.addresses[8],
      market: this.addresses[9],
      nation: this.addresses[s.me],
      owner: this.session.publicKey,
    };
    let ix: TransactionInstruction | TransactionInstruction[];
    switch (kind) {
      case "Buy":
      case "Sell": {
        if (!Number.isInteger(q) || q < 1 || q > 32)
          throw Error("Choose 1 to 32 units per transaction");
        ix = Array.from({ length: q }, () =>
          this.ix("trade", ac, [g, Number(kind === "Buy")]),
        );
        break;
      }
      case "Offer":
        ix = this.ix("offer", ac, [g, ...u32(q), ...u32(p)]);
        break;
      case "Fill": {
        const o = s.n[rival].offers[slot];
        if (!o) throw Error("Offer no longer open");
        ix = this.ix(
          "fill",
          { ...ac, seller: ac.nation, buyer: this.addresses[rival] },
          [o.slot ?? slot, rate],
        );
        break;
      }
      case "Tariffs":
        ix = this.ix("tariff", ac, [rival, rate]);
        break;
      case "Feed":
        ix = this.ix("feed", ac, []);
        break;
      case "Upgrade":
        ix = this.ix("upgrade", ac, [g]);
        break;
      default:
        throw Error("Unknown action");
    }
    await this.send(ix);
    if (kind === "Fill")
      this.publish({
        arc: {
          a: s.me,
          b: rival,
          g: s.n[rival].offers[slot].g,
          id: ++this.seq,
        },
      });
  }
}
