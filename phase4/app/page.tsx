"use client";
import { Welcome } from "./lobby";
import { LiveGameClient, lookup, txLink } from "./live";
import "./lobby.css";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Coins,
  Shield,
  Leaf,
  Users,
  Clock3,
  CloudLightning,
  Trophy,
  CircleHelp,
  Volume2,
  VolumeX,
  Plus,
  Minus,
  Scan,
  ShoppingCart,
  HandCoins,
  Handshake,
  Utensils,
  ChevronsUp,
  Percent,
  X,
  ArrowUpRight,
  ArrowDownRight,
  Swords,
  Cpu,
  FlagTriangleRight,
  Store,
  ChartNoAxesColumn,
  Sun,
} from "lucide-react";
import {
  names,
  goods,
  levels,
  colors,
  GameClient,
  Snapshot,
  mockClient,
  score,
  ranking,
} from "./game";
import { Flag, Good } from "./symbols";
import type { MapControls } from "./map";
const World = dynamic(() => import("./map"), {
  ssr: false,
  loading: () => <div className="loading">Charting the world…</div>,
});
const actions = ["Buy", "Sell", "Offer", "Feed", "Upgrade", "Tariffs"],
  icons = [ShoppingCart, HandCoins, Handshake, Utensils, ChevronsUp, Percent];
const levelIcons = [Cpu, Leaf, Shield];
const money = (v: number) => "$" + v.toLocaleString("en-US");
function Summary({ s, i }: { s: Snapshot; i: number }) {
  const a = s.n[i];
  return (
    <>
      <div className="cash">
        <Coins />
        {money(a.cash)}
        <span />
        <Users />
        {a.pop}
        <small>/150</small>
      </div>
      <div className="bar">
        <b style={{ width: a.pop / 1.5 + "%" }} />
      </div>
      <div className="stocks">
        {a.stock.map((v, j) => (
          <div key={j} title={goods[j]}>
            <Good i={j} />
            {v}
          </div>
        ))}
      </div>
      <div className="levels">
        {a.lv.map((v, j) => {
          const I = levelIcons[j];
          return (
            <div key={j} title={levels[j]}>
              <I />
              {v}
            </div>
          );
        })}
      </div>
    </>
  );
}
function Market({ s, buy }: { s: Snapshot; buy: (g: number) => void }) {
  return (
    <>
      {s.prices.map((p, g) => {
        const D =
          s.delta[g] > 0
            ? ArrowUpRight
            : s.delta[g] < 0
              ? ArrowDownRight
              : Minus;
        return (
          <button className="price" key={g} onClick={() => buy(g)}>
            <Good i={g} />
            {goods[g]}
            <span />
            {money(p)}
            <D
              size={16}
              color={
                s.delta[g] > 0
                  ? "#26935e"
                  : s.delta[g] < 0
                    ? "#ca5342"
                    : "#a89e86"
              }
            />
          </button>
        );
      })}
    </>
  );
}
function Clouds() {
  return (
    <svg className="clouds" viewBox="0 0 1400 800" preserveAspectRatio="none">
      <defs>
        <radialGradient id="puff" cx=".42" cy=".28" r=".7">
          <stop stopColor="#fff" />
          <stop offset=".72" stopColor="#edfaff" />
          <stop offset="1" stopColor="#c2e6f3" />
        </radialGradient>
      </defs>
      {[0, 1, 2, 3].map((i) => (
        <g
          key={i}
          transform={
            "translate(" +
            (i % 2 ? 1400 : 0) +
            " " +
            (i > 1 ? 800 : 0) +
            ") scale(" +
            (i % 2 ? -1 : 1) +
            " " +
            (i > 1 ? -1 : 1) +
            ")"
          }
        >
          {Array.from({ length: 21 }, (_, j) => (
            <circle
              key={j}
              cx={j < 13 ? j * 30 : -12}
              cy={j < 13 ? -10 : j * 35 - 445}
              r={Math.max(
                15,
                85 - (j < 13 ? j : j - 13) * 6 + Math.sin(j * 11) * 17,
              )}
              fill="url(#puff)"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
export default function Page() {
  const [client] = useState(mockClient);
  const [mock, setMock] = useState<boolean>();
  useEffect(
    () => setMock(new URLSearchParams(location.search).get("mock") === "1"),
    [],
  );
  if (mock === undefined)
    return <main className="waiting">Opening TARRRIF…</main>;
  return mock ? (
    <Game client={client} />
  ) : (
    <Welcome play={(live) => <Game client={live} />} />
  );
}
function NextLobby({ client }: { client: LiveGameClient }) {
  return <a href="/">Rooms</a>;
}
function Prize({ client, bot }: { client: LiveGameClient; bot: boolean }) {
  const [link, setLink] = useState<string>();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let closed = false,
      timer: ReturnType<typeof setTimeout>,
      tries = 0;
    async function check() {
      const url = await client.trophy().catch(() => undefined);
      if (closed) return;
      if (url) setLink(url);
      else {
        if (++tries > 12) setSlow(true);
        timer = setTimeout(check, tries > 12 ? 30000 : 5000);
      }
    }
    void check();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [client]);
  return (
    <div className="prize">
      <img src="/trophy.svg" alt="Champion trophy" width="46" height="46" />
      <div>
        {link ? (
          <a href={link} target="_blank" rel="noreferrer">
            Trophy NFT ↗
          </a>
        ) : slow ? (
          "Trophy not yet verified"
        ) : (
          "Settling trophy…"
        )}
        <br />
        <small>
          {bot ? "Bot prize · Keeper wallet" : "Winner’s wallet · Devnet"}
        </small>
      </div>
      <NextLobby client={client} />
    </div>
  );
}
function Game({ client }: { client: GameClient }) {
  const s = useSyncExternalStore(
    client.subscribe,
    client.getSnapshot,
    client.getSnapshot,
  );
  const [sel, S] = useState(-1),
    [tab, T] = useState(""),
    [g, G] = useState(0),
    [q, Q] = useState(1),
    [p, P] = useState(50),
    [rival, R] = useState(2),
    [rate, A] = useState(10),
    [slot, L] = useState(0),
    [toast, N] = useState(""),
    [mute, M] = useState(false),
    [busy, B] = useState(false);
  const controls = useRef<MapControls | null>(null),
    audio = useRef<AudioContext | null>(null);
  const me = s.me,
    i = sel < 0 ? me : sel,
    a = s.n[i],
    my = s.n[me],
    spectator = s.live && !s.playing,
    trade = s.live ? s.phase === 1 && s.time > 60 : s.time > 60,
    war = s.round !== 1;
  const seconds = (s.live ? s.phase === 1 : trade)
      ? Math.max(0, s.time - 60)
      : s.time,
    clock =
      Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  const winner = s.winner,
    mode = winner !== null ? "Winner" : tab;
  function tone(hz = 520) {
    if (mute || !window.AudioContext) return;
    const c = (audio.current ??= new AudioContext()),
      o = c.createOscillator(),
      v = c.createGain();
    o.frequency.value = hz;
    v.gain.value = 0.042;
    v.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.16);
    o.connect(v).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.17);
  }
  function close() {
    T("");
    S(-1);
  }
  function open(name: string, j = 0) {
    if (spectator && [...actions, "Fill"].includes(name)) return;
    tone();
    T(name);
    S(-1);
    if (name === "Tariffs") {
      const j = rival === me ? (me + 1) % 8 : rival;
      R(j);
      A(my.tariffs[j]);
    }
    G(j);
    Q(1);
    P(s.prices[j]);
    N("");
  }
  function select(j: number) {
    tone();
    S(j);
    T("Nation");
    N("");
  }
  function fill(j: number, l: number) {
    open("Fill");
    R(j);
    L(l);
    A(s.n[j].tariffs[me]);
  }
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => N(""), 3000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  useEffect(() => {
    if (
      s.live
        ? (s.phase === 1 && s.time === 70) ||
          (s.phase === 2 && s.time === s.resultSeconds)
        : s.time === 60 || s.time === 70
    )
      tone(war ? 138 : 270);
  }, [s.time]);
  const order = s.n[rival]?.offers[slot];
  async function submit() {
    B(true);
    try {
      await client.act({ kind: mode, g, q, p, rival, slot, rate });
      tone(780);
      N(
        (
          {
            Feed: "Population increased",
            Tariffs: "Tariff saved",
            Fill: "Deal complete",
            Offer: "Offer posted",
            Upgrade: "Level upgraded",
            Buy: "Purchase complete",
            Sell: "Sale complete",
          } as Record<string, string>
        )[mode],
      );
      close();
    } catch (e) {
      const message = (e as Error).message;
      N(
        /rpc|fetch|network|timeout|429|503|blockhash/i.test(message)
          ? "RPC unavailable. Check Explorer, then reconnect before retrying."
          : message,
      );
    } finally {
      B(false);
    }
  }
  const action = actions.includes(mode) || mode === "Fill";
  const title =
    mode === "Nation"
      ? names[i]
      : mode === "Winner"
        ? "Match complete"
        : mode === "Fill"
          ? "Fill offer"
          : mode;
  const offers = (j: number) =>
    s.n[j].offers.map((o, l) => (
      <button
        key={j + "-" + l}
        disabled={!!spectator || j === me || !trade}
        onClick={() => fill(j, l)}
        className="order"
      >
        <Flag i={j} />
        {names[j]}
        <span />
        {o.q} × <Good i={o.g} /> {money(o.p)} {j !== me ? "›" : ""}
      </button>
    ));
  const total = () => {
    let v = 0,
      price = s.prices[g];
    for (let j = 0; j < Math.min(10000, q); j++) {
      if (mode === "Sell") price = Math.max(10, price - 5);
      v += price;
      if (mode === "Buy") price = Math.min(200, price + 5);
    }
    return v;
  };
  return (
    <main>
      <World s={s} selected={sel} open={select} controls={controls} />
      <Clouds />
      {(s.stale || s.stuck) && (
        <div className="recovery" role="alert">
          {s.stale
            ? "Rollup offline. Your seat is saved."
            : "Round delayed. Waiting for the keeper or VRF."}
          <button onClick={() => location.reload()}>Reconnect</button>
          <a href="/">Rooms</a>
        </div>
      )}
      <div className="brand">
        <span>
          <FlagTriangleRight />
        </span>
        TARRRIF
      </div>
      <header className="wood">
        <div className="round">
          <small>ROUND</small>
          <b>
            {s.round} <em>/ 3</em>
          </b>
        </div>
        <div className="clock">
          <Clock3 />
          <div>
            <small>{trade ? "TRADE" : "RESULTS"}</small>
            {clock}
          </div>
        </div>
        <button
          className={"threat " + (war ? "red" : "")}
          onClick={() => open("Threat")}
        >
          <span>{war ? <Swords /> : <CloudLightning />}</span>
          <div>
            <small>{trade ? "INCOMING" : "STRIKE"}</small>
            {["Climate 20", "War 30", "Climate + War"][s.round - 1]}
          </div>
        </button>
      </header>
      <div className="tools">
        {[Trophy, CircleHelp, mute ? VolumeX : Volume2].map((Icon, j) => (
          <button
            key={j}
            title={["Leaderboard", "How to play", mute ? "Unmute" : "Mute"][j]}
            className="wood circle"
            onClick={() =>
              j === 2 ? M(!mute) : open(j ? "How to play" : "Leaderboard")
            }
          >
            <Icon />
          </button>
        ))}
      </div>
      {!spectator && (
        <aside className="mine paper">
          <button className="ribbon" onClick={() => select(me)}>
            <Flag i={me} />
            {names[me]}
            <span /> <small>YOU</small>
          </button>
          <Summary s={s} i={me} />
        </aside>
      )}
      <aside className="market paper">
        <button className="ribbon" onClick={() => open("Market")}>
          <Store />
          Market
          <span />
          <ChartNoAxesColumn />
        </button>
        <Market s={s} buy={(j) => open("Buy", j)} />
      </aside>
      <div className="zoom">
        {[Plus, Minus, Scan].map((I, j) => (
          <button
            className="paper"
            key={j}
            title={["Zoom in", "Zoom out", "Reset view"][j]}
            onClick={() => {
              if (j === 2) {
                close();
                controls.current?.home();
              } else controls.current?.zoom(j ? 0.8 : 1.25);
            }}
          >
            <I />
          </button>
        ))}
      </div>
      {client instanceof LiveGameClient ? (
        <div className="livebar" data-ws={s.ws}>
          <a target="_blank" href={client.gameLink} rel="noreferrer">
            {s.stale ? "Reconnecting" : "● Live · Devnet"} ↗
          </a>
          {s.transaction && (
            <a target="_blank" href={txLink(s.transaction)} rel="noreferrer">
              Transaction ↗
            </a>
          )}
          <a href="/">Rooms</a>
          {spectator && <b>{s.phase === 3 ? "Finished" : "Watching"}</b>}
          {s.playing && (
            <button onClick={() => client.revoke().catch((e) => N(e.message))}>
              End session
            </button>
          )}
        </div>
      ) : (
        <a className="status" href="?">
          <span />
          Mock game · Go live
        </a>
      )}
      {!spectator && (
        <nav className="wood">
          {actions.map((name, j) => {
            const Icon = icons[j];
            return (
              <button
                key={name}
                className={mode === name ? "active" : ""}
                onClick={() => (mode === name ? close() : open(name))}
              >
                <Icon />
                {name}
                {j === 2 &&
                  s.n.some((n, k) => k !== me && n.offers.length > 0) && <i />}
              </button>
            );
          })}
        </nav>
      )}
      {!spectator &&
        s.damage &&
        (s.time > (s.resultSeconds ?? 60) - 10 || s.live) &&
        !mode && (
          <div className="result paper">
            Round {s.round} ·{" "}
            {s.n[me].pop
              ? names[me] + " lost " + s.damage[me] + " population"
              : names[me] + " eliminated"}
          </div>
        )}
      {mode && (
        <section
          role="dialog"
          aria-label={title}
          className={"panel paper " + (sel >= 0 ? "inspect" : "")}
        >
          <div className="ribbon">
            {sel >= 0 && <Flag i={i} />}
            {title}
            <span />
            {winner === null && (
              <button title="Close" onClick={close}>
                <X />
              </button>
            )}
          </div>
          <div className="content">
            {mode === "Nation" && (
              <>
                <div className="row">
                  <Good i={i >> 1} />
                  {a.alias} · {goods[i >> 1]}
                  <span /> <Trophy size={17} />
                  {score(s, i)}
                </div>
                <Summary s={s} i={i} />
                <div className="row">
                  {levels.map((l, j) => (
                    <small key={l}>
                      {l} {a.lv[j]}/3
                    </small>
                  ))}
                </div>
                <h3>Market prices</h3>
                <Market s={s} buy={(j) => open("Buy", j)} />
                <h3>Buy offers · {a.offers.length}/3</h3>
                {offers(i)}
                {!a.offers.length && <p>No open offers</p>}
                {spectator ? null : i !== me ? (
                  <>
                    <p>Tariff on your sales · {a.tariffs[me]}%</p>
                    <button
                      className="primary"
                      onClick={() => {
                        open("Tariffs");
                        R(i);
                        A(my.tariffs[i]);
                      }}
                    >
                      Your tariff · {my.tariffs[i]}%
                    </button>
                  </>
                ) : (
                  <button className="primary" onClick={() => open("Offer")}>
                    Post an offer
                  </button>
                )}
              </>
            )}
            {mode === "Market" && <Market s={s} buy={(j) => open("Buy", j)} />}
            {mode === "How to play" && (
              <>
                <p>
                  Lead {names[me]} through three rounds. Each starts with 10
                  units of your good per 100 people, rounded down.
                </p>
                <p>
                  Trade for 120 seconds. Buy or sell at moving prices, post a
                  funded buy offer, or fill another nation’s offer. Set a
                  maximum tariff before selling.
                </p>
                <p>
                  Feed costs 2 Food for 10 people. Spend 4 Chips on Tech, 4
                  Energy on Green or 4 Minerals on Shield. Green protects
                  against climate. Shield helps in war.
                </p>
                <p>
                  Survive each strike. Last standing wins, otherwise highest
                  cash + liquidation value + 350 per Tech + 5 per person wins.
                </p>
                <p>
                  Drag to pan, scroll or pinch to zoom. Tap a nation to inspect
                  it.
                </p>
              </>
            )}
            {mode === "Threat" && (
              <>
                <p>
                  {
                    [
                      "Climate · 20 damage",
                      "War · 30 damage",
                      "Climate · 50 then War · 50",
                    ][s.round - 1]
                  }
                </p>
                <p>
                  {trade
                    ? "Strike in " + clock
                    : "Results · " + clock + " remaining"}
                </p>
                {s.pairs.map(([a, b]) => (
                  <p key={a}>
                    {names[a]} vs {names[b]}
                  </p>
                ))}
                {s.damage?.map((d, i) => (
                  <p key={i}>
                    {names[i]} −{d}
                  </p>
                ))}
              </>
            )}
            {(mode === "Leaderboard" || winner !== null) && (
              <>
                {winner !== null && (
                  <h2>
                    <Trophy />
                    {winner === 255 ? "No survivors" : names[winner] + " wins"}
                  </h2>
                )}
                {winner !== null &&
                  winner !== 255 &&
                  client instanceof LiveGameClient && (
                    <Prize client={client} bot={!!s.n[winner]?.bot} />
                  )}
                {winner === 255 && client instanceof LiveGameClient && (
                  <NextLobby client={client} />
                )}
                {ranking(s).map((j, k) => (
                  <button
                    className="order"
                    key={j}
                    onClick={() => winner === null && select(j)}
                  >
                    {k + 1}
                    <Flag i={j} />
                    {names[j]}
                    <span />
                    {s.n[j].pop ? score(s, j) : "Out"}
                  </button>
                ))}
              </>
            )}
            {action && (
              <>
                {["Buy", "Sell", "Offer", "Upgrade"].includes(mode) && (
                  <div className="choices">
                    {(mode === "Upgrade" ? levels : goods).map((v, j) => (
                      <button
                        key={j}
                        className={g === j ? "chosen" : ""}
                        onClick={() => {
                          G(j);
                          P(s.prices[j]);
                        }}
                      >
                        <Good i={mode === "Upgrade" ? [3, 1, 2][j] : j} />
                        {v}
                      </button>
                    ))}
                  </div>
                )}
                {["Buy", "Sell", "Offer"].includes(mode) && (
                  <label>
                    Quantity
                    <input
                      type="number"
                      min="1"
                      value={q || ""}
                      onChange={(e) => Q(+e.target.value)}
                    />
                  </label>
                )}
                {mode === "Offer" && (
                  <label>
                    Unit price
                    <input
                      type="number"
                      min="1"
                      value={p || ""}
                      onChange={(e) => P(+e.target.value)}
                    />
                  </label>
                )}
                {mode === "Feed" && (
                  <p>
                    Spend 2 Food for 10 population. Current population {my.pop}
                    /150.
                  </p>
                )}
                {mode === "Upgrade" && (
                  <p>
                    Spend 4 {goods[[3, 1, 2][g]]} to improve {levels[g]}.
                    Current level {my.lv[g]}/3.
                  </p>
                )}
                {mode === "Tariffs" && (
                  <label>
                    Rival
                    <select
                      value={rival}
                      onChange={(e) => {
                        R(+e.target.value);
                        A(my.tariffs[+e.target.value]);
                      }}
                    >
                      {names.map(
                        (v, j) =>
                          j !== me && (
                            <option key={v} value={j}>
                              {v}
                            </option>
                          ),
                      )}
                    </select>
                  </label>
                )}
                {mode === "Fill" && order && (
                  <p>
                    {names[rival]} buys {order.q} {goods[order.g]} for{" "}
                    {money(order.q * order.p)}. Their tariff is{" "}
                    {s.n[rival].tariffs[me]}%. You receive{" "}
                    {money(
                      order.q * order.p -
                        Math.floor(
                          (order.q * order.p * s.n[rival].tariffs[me]) / 100,
                        ),
                    )}
                    .
                  </p>
                )}
                {["Tariffs", "Fill"].includes(mode) && (
                  <label>
                    {mode === "Fill" ? "Maximum tariff" : "Your tariff"}
                    <select value={rate} onChange={(e) => A(+e.target.value)}>
                      {[0, 10, 25].map((v) => (
                        <option key={v} value={v}>
                          {v}%
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  className="primary"
                  disabled={busy || !trade || !my.pop || !!s.stale || !!s.stuck}
                  onClick={submit}
                >
                  {!trade
                    ? "Trading closed"
                    : mode === "Offer"
                      ? "Lock " + money(q * p) + " and post"
                      : mode === "Tariffs"
                        ? "Set tariff"
                        : mode === "Fill"
                          ? "Confirm sale"
                          : mode +
                            (["Buy", "Sell"].includes(mode)
                              ? " · " + money(total())
                              : "")}
                </button>
                {mode === "Offer" && (
                  <>
                    <h3>Open buy offers</h3>
                    {names.map((_, j) => offers(j))}
                  </>
                )}
              </>
            )}
          </div>
        </section>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
