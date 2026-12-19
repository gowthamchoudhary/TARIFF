"use client";
import { Landing } from "./landing";
import { difficulties, threat } from "./modes";
import { Guide } from "./guide";
import { authenticate, historyFor, type RecordRow } from "./account";
import { useEffect, useState } from "react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { FlagTriangleRight } from "lucide-react";

const endpoint =
  process.env.NEXT_PUBLIC_KEEPER_URL?.trim().replace(/\/$/, "") ||
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8787" : "");
export type Room = {
  id: string;
  mode: "solo" | "invite";
  creator: string;
  state: string;
};
export function roomId(input: string) {
  const value = input.trim();
  const id = value.includes("?")
    ? new URL(value, location.href).searchParams.get("room")
    : value;
  try {
    if (id && new PublicKey(id).toBase58() === id) return id;
  } catch {}
  throw Error("Paste a valid room link or room ID.");
}
export async function request(path: string, body?: object): Promise<Room> {
  if (!endpoint) throw Error("Keeper URL missing. Contact the host.");
  const r = await fetch(endpoint + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  }).catch(() => {
    throw Error("Room service unavailable. Check your connection and retry.");
  });
  const data = await r.json().catch(() => null);
  if (r.status === 409 && data?.id) return data;
  if (!r.ok || !data?.id)
    throw Error(data?.error || "Keeper did not respond. Retry shortly.");
  return data;
}
export function Share({ id }: { id: string }) {
  const [copied, set] = useState("");
  const url = location.origin + "/?room=" + id;
  return (
    <div className="share">
      <input
        aria-label="Room link"
        value={url}
        readOnly
        onFocus={(e) => e.currentTarget.select()}
      />
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            set("Copied");
          } catch {
            set("Select link");
          }
        }}
      >
        {copied || "Copy link"}
      </button>
      <a href={url + "&watch=1"}>Watch</a>
    </div>
  );
}
export function Rooms() {
  const [rounds, total] = useState(3),
    [difficulty, level] = useState(1);
  const [landing, home] = useState(
    () => !new URLSearchParams(location.search).has("rooms"),
  );
  const [intro, show] = useState(false);
  const [captain, setCaptain] = useState("");
  const [input, I] = useState(""),
    [busy, B] = useState(""),
    [error, E] = useState("");
  const [wallet] = useState(() => new PhantomWalletAdapter());
  const [account, user] = useState(""),
    [records, save] = useState<RecordRow[]>([]),
    [partial, warn] = useState(false);
  useEffect(() => {
    const clear = () => {
      user("");
      setCaptain("");
      save([]);
      warn(false);
    };
    wallet.on("disconnect", clear);
    wallet.on("connect", clear);
    return () => {
      wallet.off("disconnect", clear);
      wallet.off("connect", clear);
    };
  }, [wallet]);
  async function login(alias?: string, guide = false) {
    E("");
    B("Approve sign-in in Phantom");
    try {
      if (wallet.readyState === "NotDetected")
        throw Error("Install Phantom and select Solana Devnet.");
      await wallet.connect();
      const pk = await authenticate(wallet);
      const key = "tarrrif:alias:" + pk.toBase58();
      if (alias) localStorage.setItem(key, alias);
      setCaptain(localStorage.getItem(key) || "");
      user(pk.toBase58());
      if (guide) {
        show(true);
        home(false);
      }
      B("Reading your matches from Devnet and MagicBlock");
      const result = await historyFor(pk);
      if (wallet.publicKey?.equals(pk)) {
        save(result.rows);
        warn(result.partial);
      }
    } catch (e) {
      E((e as Error).message || "Sign-in cancelled. Retry with Phantom.");
    } finally {
      B("");
    }
  }
  const recent =
    account && localStorage.getItem("tarrrif:last-room:" + account);
  function enter(watch: boolean) {
    try {
      location.assign("/?room=" + roomId(input) + (watch ? "&watch=1" : ""));
    } catch (e) {
      E((e as Error).message);
    }
  }
  async function create(mode: "invite" | "solo") {
    E("");
    B("Connect Phantom on Devnet");
    try {
      if (wallet.readyState === "NotDetected")
        throw Error("Install Phantom, switch to Solana Devnet and retry.");
      await wallet.connect();
      const provider = (window as any).phantom?.solana;
      if (
        /mainnet|testnet|localnet/i.test(
          provider?.network ?? provider?.chainId ?? "",
        )
      )
        throw Error(
          "Wrong network. Switch Phantom to Solana Devnet and retry.",
        );
      const key = wallet.publicKey!.toBase58(),
        at = Date.now(),
        nonce = crypto.randomUUID();
      B("Approve the room request in Phantom");
      const text = [
        "TARRRIF devnet room",
        mode,
        key,
        at,
        nonce,
        rounds,
        difficulty,
      ].join("\n");
      const signature = bs58.encode(
        await wallet.signMessage(new TextEncoder().encode(text)),
      );
      B("Reserving a room");
      const r = await request("/rooms", {
        wallet: key,
        at,
        nonce,
        rounds,
        difficulty,
        mode,
        signature,
      });
      localStorage.setItem("tarrrif:last-room:" + key, r.id);
      sessionStorage.setItem("tarrrif:owner:" + r.id, key);
      location.assign("/?room=" + r.id);
    } catch (e) {
      E((e as Error).message || "Wallet request cancelled. Retry when ready.");
      B("");
    }
  }
  if (landing)
    return (
      <Landing
        busy={busy}
        error={error}
        login={(name) => login(name, true)}
        guest={(rooms) => {
          E("");
          show(!rooms);
          home(false);
        }}
      />
    );
  return (
    <main className="lobby roomhome">
      <div className="lobbybox">
        <div className="word">
          <FlagTriangleRight />
          TARRRIF
        </div>
        <div className="paper join">
          {intro ? (
            <>
              <div className="ribbon">Solana Devnet · Captain’s guide</div>
              <Guide
                done={() => {
                  localStorage.setItem("tarrrif:guide:v1", "1");
                  show(false);
                }}
              />
            </>
          ) : (
            <>
              {" "}
              <div className="ribbon">Play on Devnet</div>
              <button className="skip" onClick={() => show(true)}>
                How to play · Blockchain
              </button>
              {account ? (
                <section className="passport">
                  <b>
                    {captain || "Captain"} / {account.slice(0, 5)}…
                    {account.slice(-5)}
                  </b>{" "}
                  <button
                    onClick={async () => {
                      await wallet.disconnect();
                      home(true);
                    }}
                  >
                    Sign out
                  </button>
                  {records.map((row) => (
                    <a key={row.room} href={"/?room=" + row.room}>
                      {row.alias} · {row.nation} ·{" "}
                      {row.phase === 3
                        ? "Results"
                        : row.phase
                          ? "Resume round " + row.round
                          : "Waiting"}{" "}
                      ↗
                    </a>
                  ))}
                  {!busy && !partial && !records.length && (
                    <p>No claimed nations yet.</p>
                  )}
                  {partial && (
                    <p>
                      Some matches could not load.{" "}
                      <button onClick={() => login()}>Retry</button>
                    </p>
                  )}
                </section>
              ) : (
                <>
                  <button
                    className="primary"
                    disabled={!!busy}
                    onClick={() => login()}
                  >
                    Sign in with Phantom
                  </button>
                  <p>
                    Recover matches using the same wallet on any device. New
                    players can sign in by creating a room.
                  </p>
                </>
              )}
              <fieldset disabled={!!busy} className="matchOptions">
                <legend>Set up your match</legend>
                <strong>Rounds</strong>
                <div className="chapters">
                  {[3, 5, 10].map((n) => (
                    <button
                      key={n}
                      onClick={() => total(n)}
                      aria-pressed={rounds === n}
                    >
                      {n} rounds
                    </button>
                  ))}
                </div>
                <strong>Difficulty</strong>
                <div className="chapters">
                  {difficulties.map((v, i) => (
                    <button
                      key={v}
                      onClick={() => level(i)}
                      aria-pressed={difficulty === i}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <p aria-live="polite">
                  Climate and war alternate for {rounds - 1} rounds. Climate
                  deals {threat(1, rounds, difficulty).damage} damage and war
                  deals {threat(2, rounds, difficulty).damage}. Round {rounds}{" "}
                  brings both at {threat(rounds, rounds, difficulty).damage}{" "}
                  each.
                </p>
              </fieldset>{" "}
              <button
                disabled={!!busy}
                className="quick"
                onClick={() => create("solo")}
              >
                Play vs bots
              </button>
              <button
                disabled={!!busy}
                className="primary"
                onClick={() => create("invite")}
              >
                Invite
              </button>
              <p>
                Invite a friend. Two players start the countdown. Bots fill free
                seats.
              </p>
              <p>
                Phantom signs a room request, then a separate seat approval. One
                active room per creator.
              </p>
              {busy && <p role="status">{busy}</p>}
              {error && (
                <p role="alert">
                  {error}{" "}
                  <a
                    href="https://faucet.solana.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Devnet faucet
                  </a>
                </p>
              )}
              <label>
                Room link or ID
                <input
                  value={input}
                  onChange={(e) => I(e.target.value)}
                  placeholder="Paste an invite or spectator link"
                />
              </label>
              <div className="roomlinks">
                <button onClick={() => enter(false)}>Join room</button>
                <button onClick={() => enter(true)}>Watch</button>
              </div>
              {recent && (
                <a href={"/?room=" + encodeURIComponent(recent)}>
                  Return to last room
                </a>
              )}
            </>
          )}
          <footer>
            <button onClick={() => home(true)}>Home</button>
            <a
              href="https://phantom.com/download"
              target="_blank"
              rel="noreferrer"
            >
              Get Phantom
            </a>
          </footer>
        </div>
      </div>
    </main>
  );
}
