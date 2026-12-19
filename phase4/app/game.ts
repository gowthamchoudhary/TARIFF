export const names = [
    "India",
    "Brazil",
    "USA",
    "Saudi Arabia",
    "China",
    "Australia",
    "Taiwan",
    "Japan",
  ],
  codes = ["in", "br", "us", "sa", "cn", "au", "tw", "jp"],
  ids = [356, 76, 840, 682, 156, 36, 158, 392];
export const goods = ["Food", "Energy", "Minerals", "Chips"],
  levels = ["Tech", "Green", "Shield"],
  colors = ["#df8d1e", "#009b9e", "#8457b9", "#d94c52"];
export const coords = [
  [78, 21],
  [-52, -10],
  [-101, 39],
  [45, 24],
  [100, 36],
  [134, -25],
  [121, 23],
  [138, 37],
];
export type Offer = { slot?: number; g: number; q: number; p: number };
type Nation = {
  owner?: string;
  bot?: boolean;
  alias: string;
  cash: number;
  pop: number;
  stock: number[];
  lv: number[];
  tariffs: number[];
  offers: Offer[];
};
export type Snapshot = {
  live?: boolean;
  connected?: boolean;
  playing?: boolean;
  phase?: number;
  transaction?: string;
  stale?: boolean;
  stuck?: boolean;
  ws?: number;
  tradeSeconds?: number;
  resultSeconds?: number;
  scores?: number[];
  n: Nation[];
  me: number;
  round: number;
  total?: number;
  difficulty?: number;
  time: number;
  prices: number[];
  delta: number[];
  pairs: number[][];
  winner: number | null;
  arc?: { a: number; b: number; g: number; id: number };
  damage?: number[];
};
export type Command = {
  kind: string;
  g: number;
  q: number;
  p: number;
  rival: number;
  slot: number;
  rate: number;
};
export interface GameClient {
  getSnapshot(): Snapshot;
  subscribe(f: () => void): () => void;
  act(c: Command): Promise<void>;
}
export function score(s: Snapshot, i: number) {
  const a = s.n[i];
  if (s.scores) return s.scores[i];
  if (!a.pop) return 0;
  return (
    a.cash +
    5 * a.pop +
    350 * a.lv[0] +
    a.stock.reduce((v, q, g) => {
      const p = s.prices[g],
        n = Math.min(q, Math.floor((p - 10) / 5));
      return v + n * p - (5 * n * (n + 1)) / 2 + (q - n) * 10;
    }, 0)
  );
}
export function ranking(s: Snapshot) {
  return names
    .map((_, i) => i)
    .sort(
      (a, b) =>
        Number(!!s.n[b].pop) - Number(!!s.n[a].pop) ||
        score(s, b) - score(s, a),
    );
}
function initial(): Snapshot {
  const n = [
    "Asha",
    "Rio",
    "Atlas",
    "Noor",
    "Jade",
    "Sunny",
    "Lin",
    "Sora",
  ].map((alias, i) => ({
    alias,
    cash: 1000,
    pop: 100,
    stock: goods.map((_, j) => (j === i >> 1 ? 10 : 0)),
    lv: [0, 0, 0],
    tariffs: names.map(() => 0),
    offers: [] as Offer[],
  }));
  n[2].offers.push({ g: 0, q: 2, p: 60 });
  n[2].cash -= 120;
  n[2].tariffs[0] = 10;
  return {
    n,
    me: 0,
    round: 1,
    time: 180,
    prices: [50, 50, 50, 50],
    delta: [0, 0, 0, 0],
    pairs: [],
    winner: null,
  };
}
export function mockClient(): GameClient {
  let s = initial(),
    timer: ReturnType<typeof setInterval>;
  const listeners = new Set<() => void>();
  function publish(next: Snapshot) {
    s = next;
    listeners.forEach((f) => f());
  }
  function tick() {
    if (s.winner !== null) return;
    const d = structuredClone(s);
    d.time--;
    if (d.time === 60) {
      const prev = d.n.map((a) => a.pop),
        base = d.round === 1 ? 20 : 50;
      function distribute() {
        const live = d.n.filter((a) => a.pop);
        for (const a of d.n)
          if (!a.pop)
            a.stock = a.stock.map((q, g) => {
              live.forEach((b) => (b.stock[g] += Math.floor(q / live.length)));
              return 0;
            });
      }
      for (const a of d.n) {
        for (const o of a.offers) a.cash += o.q * o.p;
        a.offers = [];
        if (d.round !== 2)
          a.pop = Math.max(
            0,
            a.pop - Math.max(0, base - Math.floor((a.pop * a.lv[1]) / 10)),
          );
      }
      distribute();
      for (const [x, y] of d.pairs) {
        const a = d.n[x],
          b = d.n[y],
          f = (z: Nation) => z.lv[2] * z.pop,
          w = d.round === 2 ? 30 : 50;
        if (!a.pop || !b.pop) continue;
        if (f(a) === f(b)) {
          for (const z of [a, b])
            z.pop = Math.max(0, z.pop - Math.floor(w / 2));
        } else {
          const [l, h] = f(a) < f(b) ? [a, b] : [b, a];
          l.pop = Math.max(0, l.pop - Math.max(0, w - Math.floor(f(l) / 10)));
          l.stock = l.stock.map((q, g) => {
            const t = Math.floor(q / 5);
            h.stock[g] += t;
            return q - t;
          });
        }
      }
      distribute();
      d.damage = prev.map((v, i) => v - d.n[i].pop);
      if (d.n.filter((a) => a.pop).length <= 1) d.winner = ranking(d)[0];
    }
    if (!d.time) {
      if (d.round === 3) d.winner = ranking(d)[0];
      else {
        d.round++;
        d.time = 180;
        d.damage = undefined;
        const live = ranking(d).filter((i) => d.n[i].pop);
        d.pairs = [];
        while (live.length > 1) d.pairs.push([live.shift()!, live.pop()!]);
        d.n.forEach((a, i) => (a.stock[i >> 1] += Math.floor(a.pop / 10)));
      }
    }
    publish(d);
  }
  return {
    getSnapshot: () => s,
    subscribe(f) {
      listeners.add(f);
      if (listeners.size === 1) timer = setInterval(tick, 1000);
      return () => {
        listeners.delete(f);
        if (!listeners.size) clearInterval(timer);
      };
    },
    async act({ kind, g, q, p, rival, slot, rate }) {
      const d = structuredClone(s),
        a = d.n[d.me],
        b = d.n[rival];
      function check(ok: boolean, msg: string) {
        if (!ok) throw Error(msg);
      }
      check(d.time > 60 && !!a.pop && d.winner === null, "Trading is closed");
      const spend = (i: number, v: number) => {
        check(a.stock[i] >= v, "Need " + v + " " + goods[i]);
        a.stock[i] -= v;
      };
      check(Number.isInteger(g) && g >= 0 && g < 4, "Choose a good");
      check(
        Number.isSafeInteger(q) && q > 0 && Number.isSafeInteger(p) && p > 0,
        "Enter whole positive amounts",
      );
      if (kind === "Buy" || kind === "Sell") {
        check(q <= 10000, "Quantity too large");
        const buy = kind === "Buy",
          old = d.prices[g];
        for (let i = 0; i < q; i++) {
          if (buy) {
            check(a.cash >= d.prices[g], "Not enough cash");
            a.cash -= d.prices[g];
            a.stock[g]++;
            d.prices[g] = Math.min(200, d.prices[g] + 5);
          } else {
            spend(g, 1);
            d.prices[g] = Math.max(10, d.prices[g] - 5);
            a.cash += d.prices[g];
          }
        }
        d.delta[g] = d.prices[g] - old;
      } else if (kind === "Feed") {
        check(a.pop < 150, "Population at maximum");
        spend(0, 2);
        a.pop = Math.min(150, a.pop + 10);
      } else if (kind === "Upgrade") {
        check(a.lv[g] < 3, "Maximum level");
        spend([3, 1, 2][g], 4);
        a.lv[g]++;
      } else if (kind === "Offer") {
        check(a.offers.length < 3, "Three open offers already");
        check(a.cash >= q * p, "Not enough cash");
        a.cash -= q * p;
        a.offers.push({ g, q, p });
      } else {
        check(
          rival !== d.me && !!b?.pop && [0, 10, 25].includes(rate),
          "Select a living rival and rate",
        );
        if (kind === "Tariffs") a.tariffs[rival] = rate;
        else {
          check(kind === "Fill", "Unknown action");
          const o = b.offers[slot];
          check(!!o, "Offer unavailable");
          check(b.tariffs[d.me] <= rate, "Tariff exceeds your limit");
          spend(o.g, o.q);
          const tax = Math.floor((o.q * o.p * b.tariffs[d.me]) / 100);
          a.cash += o.q * o.p - tax;
          b.cash += tax;
          b.stock[o.g] += o.q;
          b.offers.splice(slot, 1);
          d.arc = { a: d.me, b: rival, g: o.g, id: Date.now() };
        }
      }
      publish(d);
    },
  };
}
