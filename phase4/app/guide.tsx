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
    title: "Keep your nation alive",
    items: [
      [
        Globe2,
        "Eight nations compete for one trophy",
        "Start with 100 people and 1,000 cash. Protect your people while building wealth. At zero population you are out, even if you have the most cash.",
      ],
      [
        Users,
        "Your people produce your goods",
        "Each round, every ten people produce one unit. India and Brazil grow Food, the USA and Saudi Arabia supply Energy, China and Australia mine Minerals, and Taiwan and Japan make Chips.",
      ],
      [
        Compass,
        "Choose your own nation",
        "In the room, pick any free flag. Your first 100 people produce 10 units of that nation's specialty. Keep what helps you and sell spare goods for what you lack. For example, on Normal, spend 4 Energy on Green to cut the first climate hit from 20 to 10 at 100 people.",
      ],
      [
        Trophy,
        "Win by surviving with the highest score",
        "Count cash, what your goods would actually sell for, 5 per person and 350 per Tech level. Spend 4 Chips per Tech level. If only one nation survives, it wins immediately.",
      ],
    ],
  },
  {
    title: "From production to the strike",
    items: [
      [
        Store,
        "1. Trade while the clock runs",
        "All four goods start at 50. Everyone shares the market. Buy one at 50 and the next costs 55. Sell immediately and you get 50. If someone else buys first, the price reaches 60 and your sale pays 55. Prices stay between 10 and 200 and carry into the next round.",
      ],
      [
        Wallet,
        "2. Negotiate a better price",
        "Post a buy offer to reserve cash. Tap another nation to fill its offer. On a 100 deal with a 10% tariff, the seller gets 90 and the buyer gets 10 back. Set your maximum tariff before selling. Direct deals leave market prices alone. Unfilled cash returns at the strike.",
      ],
      [
        Leaf,
        "3. Prepare for climate",
        "Check Incoming before spending. Each Green level costs 4 Energy and blocks one damage per ten people. Feed costs 2 Food for 10 people up to 150. More people mean stronger defenses and greater production.",
      ],
      [
        Swords,
        "4. Watch the war pairs",
        "Spend 4 Minerals for one Shield level. Compare Shield times population against your drawn rival. The weaker side loses 20% of each good and takes damage reduced by one tenth of its strength. Ties take half damage each. Unpaired nations sit out.",
      ],
      [
        ShieldCheck,
        "5. Read the result and rebuild",
        "When trade ends, the strike lands. Survivors share eliminated nations' goods. Climate and war alternate until the last round, when climate hits first, then war. Difficulty changes damage for everyone. Upgrades last all match and cap at level 3.",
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
  if (me.lv[1] >= 3 || me.lv[1] * me.pop >= 100 * ((s.difficulty ?? 1) + 1)) {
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
