import { useState, useEffect } from "react";
import {
  Globe2,
  ShieldCheck,
  Store,
  Swords,
  Trophy,
  Wallet,
  Boxes,
  Radio,
  Leaf,
  Users,
  Compass,
} from "lucide-react";
import idl from "./idl.json";
import { names, type Snapshot } from "./game";
const chapters = [
  {
    title: "Lead a nation",
    items: [
      [
        Globe2,
        "Eight nations. Three rounds.",
        "Choose a free flag or play against bots. Start with 1,000 cash and 100 people. Each round you produce one unit of your specialty per ten people.",
      ],
      [
        Compass,
        "Explore the world",
        "Drag to pan, pinch or scroll to zoom. Tap a flag for its stock, defenses and offers. Your own nation is marked YOU.",
      ],
      [
        Trophy,
        "Survive and outscore rivals",
        "At zero people you are out. Your goods go to survivors. The highest surviving score wins a trophy on Solana Devnet.",
      ],
    ],
  },
  {
    title: "How to play",
    items: [
      [
        Store,
        "Trade before the timer runs out",
        "Buy raises the next price by 5. Sell drops it by 5 before paying, down to 10. Post a buy offer to reserve cash or fill another player’s order. Check their tariff and set your maximum before selling.",
      ],
      [
        Leaf,
        "1   Climate · 20 damage",
        "Buy 4 Energy, then upgrade Green. Each level blocks 10 damage per 100 people. Feed 2 Food for 10 more people, up to 150.",
      ],
      [
        Swords,
        "2   War · 30 damage",
        "Spend 4 Minerals per Shield level. Shield × population decides your pair. The weaker nation loses people and 20% of its goods. Ties split damage.",
      ],
      [
        ShieldCheck,
        "3   Climate then war · 50 each",
        "Prepare both defenses. Your score is cash + what selling all stock would pay + 5 per person + 350 per Tech level. Upgrade Tech with 4 Chips.",
      ],
    ],
  },
  {
    title: "How the blockchain works",
    items: [
      [
        Wallet,
        "01   Phantom · your account",
        "Sign in to find your matches. Approve your nation to authorize a temporary game key for up to an hour. End session revokes it. Keep your wallet recovery phrase private.",
      ],
      [
        Boxes,
        "02   Solana · game rules",
        "This Three.js map shows live program accounts. Rust and Anchor check ownership, prices and trades. Game cash is separate from Devnet SOL.",
      ],
      [
        Radio,
        "03   MagicBlock · live turns",
        "A keeper schedules rounds and runs bots. The rollup processes actions and streams changes to the map. Verifiable randomness draws war pairs before trading.",
      ],
      [
        Trophy,
        "04   Verify the result",
        "Tap Transaction after a move for the rollup receipt. The keeper settles accounts on Solana Devnet and mints the winner’s trophy.",
      ],
    ],
  },
] as const;
export function Guide({
  start = 0,
  done,
}: {
  start?: number;
  done?: () => void;
}) {
  const [step, set] = useState(start);
  const chapter = chapters[step];
  useEffect(() => {
    if (done) document.querySelector(".roomhome")?.scrollTo(0, 0);
  }, [step]);
  return (
    <section className="guide">
      <div className="chapters">
        {["Welcome", "How to play", "Blockchain"].map((label, i) => (
          <button key={label} aria-pressed={i === step} onClick={() => set(i)}>
            {label}
          </button>
        ))}
      </div>
      <h2>{chapter.title}</h2>
      {chapter.items.map(([Icon, title, copy]) => (
        <article key={title}>
          <span>
            <Icon />
          </span>
          <div>
            <strong>{title}</strong>
            <p>{copy}</p>
          </div>
        </article>
      ))}
      {step === 2 && (
        <a
          href={
            "https://explorer.solana.com/address/" +
            idl.address +
            "?cluster=devnet"
          }
          target="_blank"
          rel="noreferrer"
        >
          Inspect the Solana program ↗
        </a>
      )}
      {done && (
        <>
          <button
            className="quick"
            onClick={() => (step === 2 ? done() : set(step + 1))}
          >
            {
              ["Learn to play", "Explore the technology", "Open live rooms"][
                step
              ]
            }{" "}
            →
          </button>
          {step < 2 && (
            <button className="skip" onClick={done}>
              Skip to rooms
            </button>
          )}
        </>
      )}
    </section>
  );
}
export function Coach({
  s,
  open,
}: {
  s: Snapshot;
  open: (action: string, index?: number) => void;
}) {
  const [hide, set] = useState(false);
  const me = s.n[s.me];
  if (
    hide ||
    !s.playing ||
    s.phase !== 1 ||
    s.round !== 1 ||
    s.time <= 60 ||
    !me.pop ||
    s.stale ||
    s.stuck
  )
    return null;
  let action = "Buy",
    index = 1,
    text = "Collect 4 Energy for Green. You have " + me.stock[1] + ".";
  if (me.lv[1] >= 2 || me.lv[1] * me.pop >= 200) {
    if (me.pop >= 150) return null;
    const feed = me.stock[0] >= 2;
    action = feed ? "Feed" : "Buy";
    index = 0;
    text = feed
      ? "Use 2 Food to grow by 10 people."
      : "Collect 2 Food to grow your population.";
  } else if (me.stock[1] >= 4) {
    action = "Upgrade";
    text = "Spend 4 Energy on Green before climate hits.";
  }
  if (action === "Buy" && me.cash < s.prices[index]) {
    index = me.stock.findIndex((v, j) => v > 0 && j !== index);
    if (index < 0) return null;
    action = "Sell";
    text = "Sell spare goods to raise cash.";
  }
  return (
    <div className="coach paper">
      <div>
        <b>{names[s.me]} · Round 1</b>
        <br />
        {text}
      </div>
      <button onClick={() => open(action, index)}>{action} →</button>
      <button aria-label="Dismiss tip" onClick={() => set(true)}>
        ×
      </button>
    </div>
  );
}
