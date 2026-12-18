"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LiveGameClient, lookup, txLink } from "./live";
import { names } from "./game";
import { Flag, Good } from "./symbols";
import {
  Wallet,
  Anchor,
  ExternalLink,
  FlagTriangleRight,
  Users,
  Timer,
} from "lucide-react";
import dynamic from "next/dynamic";
import type { MapControls } from "./map";
const World = dynamic(() => import("./map"), { ssr: false });
export function Welcome({
  play,
}: {
  play: (c: LiveGameClient) => React.ReactNode;
}) {
  const [client, set] = useState<LiveGameClient>(),
    [error, E] = useState("");
  useEffect(() => {
    let disposed = false,
      c: LiveGameClient | undefined;
    (async () => {
      try {
        c = new LiveGameClient(await lookup());
        if (disposed) return;
        await c.init();
        if (!disposed) set(c);
      } catch (e) {
        if (!disposed) E((e as Error).message);
      }
    })();
    return () => {
      disposed = true;
      c?.dispose();
    };
  }, []);
  return client ? (
    <Lobby client={client} play={play} />
  ) : (
    <main className="waiting">
      <div className="paper">
        <h1>TARRRIF</h1>
        <p>{error || "Finding the devnet lobby…"}</p>
        {error && (
          <button className="primary" onClick={() => location.reload()}>
            Retry
          </button>
        )}
        <a href="?mock=1">Play mock game</a>
      </div>
    </main>
  );
}
function Lobby({
  client,
  play,
}: {
  client: LiveGameClient;
  play: (c: LiveGameClient) => React.ReactNode;
}) {
  const s = useSyncExternalStore(
    client.subscribe,
    client.getSnapshot,
    client.getSnapshot,
  );
  const [alias, A] = useState(""),
    [seat, S] = useState(-1),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  const controls = useRef<MapControls | null>(null);
  const mine =
    s.connected && client.wallet.publicKey?.toBase58() === s.n[s.me].owner;
  const joined = !!s.playing && mine;
  const count = s.n.filter((n) => !n.bot).length;
  async function action() {
    B(true);
    E("");
    try {
      if (!s.connected) await client.connect();
      else await client.claim(seat, alias);
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  if ((joined && s.phase !== 0) || s.phase === 3) return <>{play(client)}</>;
  return (
    <main className="lobby">
      <World
        s={s}
        selected={-1}
        open={(i) => s.n[i].bot && S(i)}
        controls={controls}
      />
      <div className="veil" />
      <div className="lobbybox">
        <div className="word">
          <FlagTriangleRight fill="#ffe9ad" size={36} />
          TARRRIF
        </div>
        <div className="paper join">
          <div className="ribbon">
            <Anchor />
            {joined
              ? "Your seat is ready"
              : mine
                ? "Resume match"
                : s.phase
                  ? "Match underway"
                  : "Choose your nation"}
            <span />
            <a href={client.gameLink} target="_blank" rel="noreferrer">
              DEVNET ↗
            </a>
          </div>
          <div className="joininfo">
            <Users size={18} />
            {count} / 8 players <span />
            <Timer size={18} />
            {s.tradeSeconds}s trade · 3 rounds
          </div>
          {!joined && !mine && s.phase === 0 && (
            <label>
              Player alias
              <input
                maxLength={32}
                placeholder="Your name"
                value={alias}
                onChange={(e) => A(e.target.value)}
              />
            </label>
          )}
          <div className="seats">
            {names.map((name, i) => (
              <button
                key={i}
                className={(mine ? s.me : seat) === i ? "chosen" : ""}
                disabled={!!mine || !s.n[i].bot || s.phase !== 0}
                onClick={() => S(i)}
              >
                <Flag i={i} />
                <div>
                  {name}
                  <small>{s.n[i].bot ? "Bot · free" : s.n[i].alias}</small>
                </div>
                <Good i={i >> 1} />
              </button>
            ))}
          </div>
          {joined ? (
            <>
              <div className="joined">
                Playing as {s.n[s.me].alias} · {names[s.me]}
              </div>
              <p>Waiting for the keeper to start. Stay on this page.</p>
            </>
          ) : (
            <>
              <button
                className="primary"
                disabled={
                  busy ||
                  s.stale ||
                  (!!s.connected &&
                    !mine &&
                    (seat < 0 || !s.n[seat]?.bot || !alias.trim() || !!s.phase))
                }
                onClick={action}
              >
                <Wallet size={20} />
                {busy
                  ? "Connecting…"
                  : !s.connected
                    ? "Connect Phantom"
                    : mine
                      ? "Authorize session"
                      : s.phase
                        ? "Match already started"
                        : "Join & authorize session"}
              </button>
              <p>
                Use Phantom on Solana Devnet. One approval lets this tab play
                for up to one hour using game funds only.
              </p>
            </>
          )}
          {s.transaction && (
            <a target="_blank" href={txLink(s.transaction)} rel="noreferrer">
              View transaction ↗
            </a>
          )}
          {(error || s.stale) && (
            <p role="alert">
              {s.stale ? "Reconnecting to the rollup…" : error}
            </p>
          )}
          <footer>
            <a href="?mock=1">Play mock game</a>
            {s.connected ? (
              <button
                onClick={() => void client.revoke().catch((e) => E(e.message))}
              >
                Disconnect
              </button>
            ) : (
              <a
                href="https://phantom.com/download"
                target="_blank"
                rel="noreferrer"
              >
                Get Phantom ↗
              </a>
            )}
          </footer>
        </div>
      </div>
    </main>
  );
}
