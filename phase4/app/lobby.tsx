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
  const [notice, notify] = useState("");
  async function action(quick = false) {
    B(true);
    E("");
    try {
      if (!s.connected) await client.connect();
      notify(await client.walletCheck());
      if (quick && !mine) {
        const free =
          seat >= 0 && s.n[seat].bot ? seat : s.n.findIndex((n) => n.bot);
        if (free < 0 || s.phase)
          throw Error("Lobby is full or already playing. Try the next lobby.");
        const name =
          alias.trim() ||
          "Captain " + client.wallet.publicKey!.toBase58().slice(0, 4);
        S(free);
        A(name);
        await client.claim(free, name);
      } else if (s.connected) await client.claim(seat, alias);
    } catch (e) {
      const msg = (e as Error).message;
      E(
        /wrong network|cluster|mainnet|blockhash not found/i.test(msg)
          ? "Check your network. Switch Phantom to Solana Devnet and try again."
          : /insufficient (funds|lamports)/i.test(msg)
            ? "Insufficient devnet SOL. Use the faucet and retry."
            : msg,
      );
    } finally {
      B(false);
    }
  }
  const [guide, showGuide] = useState(
    () => !localStorage.getItem("tarrrif-tour") && !s.phase,
  );
  function dismiss() {
    localStorage.setItem("tarrrif-tour", "1");
    showGuide(false);
  }
  const fast = !mine && !joined && !s.phase && (
    <button
      className="quick"
      disabled={busy || s.stale}
      onClick={() => {
        dismiss();
        void action(true);
      }}
    >
      Play vs bots
    </button>
  );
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
          {guide ? (
            <>
              <div className="ribbon">
                <FlagTriangleRight />
                How to play
              </div>
              <div className="tour">
                <h2>Lead a nation for three rounds</h2>
                <h3>1 · Trade your surplus</h3>Each nation produces one good.
                Sell it, buy supplies or fill a rival’s offer. Check their
                tariff first.
                <h3>2 · Beat the alarms</h3>Feed people with Food. Spend Energy
                on Green before climate strikes and Minerals on Shield before
                war.
                <h3>3 · Win the trophy</h3>Stay alive. Cash, goods at
                liquidation value, population and Tech determine your score.
              </div>
              {fast}
              <p>
                Quick start uses Phantom on Devnet and takes a free seat in the
                public lobby. Other players can join too.
              </p>
              <button className="primary" onClick={dismiss}>
                Choose my nation
              </button>
              <footer>
                <a href="?mock=1">Try without a wallet</a>
                <a href="https://phantom.com/" target="_blank" rel="noreferrer">
                  Get Phantom ↗
                </a>
              </footer>
            </>
          ) : (
            <>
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
                        (seat < 0 ||
                          !s.n[seat]?.bot ||
                          !alias.trim() ||
                          !!s.phase))
                    }
                    onClick={() => void action()}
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
                    Use Phantom on Solana Devnet. One approval lets this tab
                    play for up to one hour using game funds only.
                  </p>
                </>
              )}
              {fast}
              {notice && <p role="status">{notice}</p>}
              {(notice || error) && (
                <a
                  href="https://faucet.solana.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Devnet faucet ↗
                </a>
              )}
              {s.transaction && (
                <a
                  target="_blank"
                  href={txLink(s.transaction)}
                  rel="noreferrer"
                >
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
                <button onClick={() => showGuide(true)}>How to play</button>
                {s.connected ? (
                  <button
                    onClick={() =>
                      void client.revoke().catch((e) => E(e.message))
                    }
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
            </>
          )}
        </div>
      </div>
    </main>
  );
}
