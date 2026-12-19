"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LiveGameClient, lookup, txLink } from "./live";
import { Rooms, request, roomId, Share, type Room } from "./rooms";
import { difficulties } from "./modes";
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
  const params = new URLSearchParams(location.search);
  const id = params.get("room"),
    watch = params.get("watch") === "1";
  if (!id && !params.has("host")) return <Rooms />;
  return <Match id={id} watch={watch} play={play} />;
}
function Match({
  id,
  watch,
  play,
}: {
  id: string | null;
  watch: boolean;
  play: (c: LiveGameClient) => React.ReactNode;
}) {
  const [room, update] = useState<Room>();
  const [progress, report] = useState("Finding match…");
  const [client, set] = useState<LiveGameClient>(),
    [error, E] = useState("");
  useEffect(() => {
    let disposed = false,
      c: LiveGameClient | undefined;
    (async () => {
      try {
        if (id) {
          roomId(id);
          for (let n = 0; !disposed; n++) {
            let r: Room;
            try {
              r = await request("/rooms/" + id);
            } catch (e) {
              // Direct chain reads also support archived rooms and temporary keeper outages.
              if (n === 0) break;
              throw e;
            }
            if (disposed) return;
            update(r);
            if (r.state === "expired")
              throw Error("This empty lobby expired. Start another room.");
            if (!["creating", "retrying"].includes(r.state)) break;
            if (n >= 80)
              throw Error(
                "Setup delayed by devnet RPC. Retry this link without creating another room.",
              );
            report(
              r.state === "retrying"
                ? "Keeper retrying devnet setup…"
                : "Creating game and delegating accounts… This can take a few minutes.",
            );
            await new Promise((resolve) => setTimeout(resolve, 3000));
          }
        }
        if (disposed) return;
        c = new LiveGameClient(await lookup(), watch);
        if (disposed) return;
        await Promise.race([
          c.init(),
          new Promise((_, reject) =>
            setTimeout(
              () => reject(Error("Rollup timed out. Retry this room.")),
              18000,
            ),
          ),
        ]);
        if (!watch && !disposed)
          await Promise.race([
            c.restore(),
            new Promise((resolve) => setTimeout(resolve, 8000)),
          ]);
        if (!disposed) set(c);
      } catch (e) {
        if (!disposed)
          E(
            (e as Error).message +
              " Check the link or retry the devnet connection.",
          );
      }
    })();
    return () => {
      disposed = true;
      c?.dispose();
    };
  }, []);
  return client ? (
    <Lobby client={client} room={room} play={play} />
  ) : (
    <main className="waiting">
      <div className="paper">
        <h1>TARRRIF</h1>
        <p role="status">{error || progress}</p>
        {room?.mode === "invite" && <Share id={room.id} />}
        <a href="/">Rooms</a>
        {error && (
          <button className="primary" onClick={() => location.reload()}>
            Retry
          </button>
        )}
        <a href="/">All rooms</a>
      </div>
    </main>
  );
}
function Lobby({
  room,
  client,
  play,
}: {
  room?: Room;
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
  const [waitingIssue, setWaitingIssue] = useState("");
  useEffect(() => {
    if (!room || s.phase) return;
    let disposed = false;
    const interval = setInterval(async () => {
      try {
        const status = await request("/rooms/" + room.id);
        if (!disposed)
          setWaitingIssue(
            status.state === "expired"
              ? "This room expired. Open a fresh room."
              : status.state === "retrying"
                ? "Keeper reconnecting. Please wait or retry this room."
                : "",
          );
      } catch {
        if (!disposed)
          setWaitingIssue(
            "Keeper unreachable. Check your connection and retry.",
          );
      }
    }, 12000);
    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [room, s.phase]);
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
      const warning = await client.walletCheck();
      notify(warning);
      if (warning && quick && !s.connected) {
        E(
          "Check the balance notice below. You may continue with sponsored play.",
        );
        return;
      }
      if (
        room?.mode === "solo" &&
        room.creator !== client.wallet.publicKey?.toBase58()
      )
        throw Error(
          "This solo room belongs to another wallet. Watch it or open your own room.",
        );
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
    () => !room && !localStorage.getItem("tarrrif-tour") && !s.phase,
  );
  function dismiss() {
    localStorage.setItem("tarrrif-tour", "1");
    showGuide(false);
  }
  const fast = room?.mode === "solo" && !mine && !joined && !s.phase && (
    <button
      className="quick"
      disabled={busy || s.stale}
      onClick={() => {
        dismiss();
        void action(true);
      }}
    >
      Claim first free nation
    </button>
  );
  if (((joined || client.watch) && s.phase !== 0) || s.phase === 3)
    return <>{play(client)}</>;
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
          {waitingIssue && (
            <div className="recovery" role="alert">
              {waitingIssue}
              <button onClick={() => location.reload()}>Retry</button>
              <a href="/">Rooms</a>
            </div>
          )}
          {room?.mode === "invite" && <Share id={room.id} />}
          {client.watch ? (
            <>
              <h2>Watching · Waiting for players</h2>
              <p>{count} of 8 seats claimed. The map opens automatically.</p>
              <a href="/">Rooms</a>
            </>
          ) : guide ? (
            <>
              <div className="ribbon">
                <FlagTriangleRight />
                How to play
              </div>
              <div className="tour">
                <h2>Lead a nation for {s.total ?? 3} rounds</h2>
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
                room. Invite links let others join before the start.
              </p>
              <button className="primary" onClick={dismiss}>
                Choose my nation
              </button>
              <footer>
                <a href="/">All rooms</a>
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
                {s.tradeSeconds}s trade · {s.total ?? 3} rounds
              </div>
              <p>
                {difficulties[s.difficulty ?? 1]} / Final round hits with
                climate and war
              </p>
              {!!s.phase && (
                <p>
                  In progress · Reconnect with the original wallet or{" "}
                  <a href={location.pathname + location.search + "&watch=1"}>
                    Watch
                  </a>
                </p>
              )}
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
                  <p>
                    {room?.mode === "invite" && count < 2
                      ? "Waiting for a second player. Share the link above."
                      : "Waiting for the keeper to start. Stay on this page."}
                  </p>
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
                  {s.stale ? (
                    <span>
                      Rollup disconnected.{" "}
                      <button onClick={() => location.reload()}>
                        Retry connection
                      </button>
                    </span>
                  ) : (
                    error
                  )}
                </p>
              )}
              <footer>
                <a href="/">Rooms</a>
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
