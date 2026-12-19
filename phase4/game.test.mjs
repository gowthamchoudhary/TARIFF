import assert from "node:assert/strict";
import test from "node:test";
import { mockClient } from "./app/game.ts";
import { readFileSync } from "node:fs";
const run = (c, kind, options = {}) =>
  c.act({ kind, g: 0, q: 1, p: 50, slot: 0, rival: 2, rate: 10, ...options });
test("market prices, upgrades, feed, tariffs", async () => {
  const c = mockClient(),
    me = () => c.getSnapshot().n[0];
  await run(c, "Buy", { g: 1, q: 5 });
  assert.equal(c.getSnapshot().prices[1], 75);
  await run(c, "Sell", { g: 1 });
  assert.equal(me().cash, 770);
  await run(c, "Upgrade", { g: 1 });
  assert.equal(me().lv[1], 1);
  await run(c, "Feed");
  assert.equal(me().pop, 110);
  await run(c, "Tariffs", { rate: 25 });
  assert.equal(me().tariffs[2], 25);
});
test("protected fill, escrow and arc", async () => {
  const c = mockClient();
  await assert.rejects(run(c, "Fill", { rate: 0 }), /Tariff/);
  await run(c, "Fill");
  const s = c.getSnapshot();
  assert.deepEqual(
    s.n.slice(0, 3).map((n) => n.cash),
    [1108, 1000, 892],
  );
  assert.equal(s.arc.a, 0);
  assert.equal(s.arc.b, 2);
  await run(c, "Offer");
  await run(c, "Offer");
  await run(c, "Offer");
  await assert.rejects(run(c, "Offer"), /Three/);
});
test("all rounds and refund", async () => {
  const orig = global.setInterval;
  let step;
  global.setInterval = (f) => {
    step = f;
    return 1;
  };
  const c = mockClient(),
    off = c.subscribe(() => {});
  global.setInterval = orig;
  await run(c, "Offer");
  for (let i = 0; i < 120; i++) step();
  assert.equal(c.getSnapshot().n[0].cash, 1000);
  assert.equal(c.getSnapshot().n[0].pop, 80);
  await assert.rejects(run(c, "Feed"), /closed/);
  for (let i = 0; i < 60; i++) step();
  assert.equal(c.getSnapshot().pairs.length, 4);
  for (let i = 0; i < 360; i++) step();
  assert.notEqual(c.getSnapshot().winner, null);
  off();
});
test("India mainland is present without date line jumps", () => {
  const rows = JSON.parse(readFileSync("public/world.json"));
  assert.equal(
    rows.some(([id]) => id === 10),
    false,
  );
  assert.ok(
    rows.find(([id]) => id === 356)?.[1].some((p) => p[0].length > 500),
  );
  for (const [, polys] of rows)
    for (const poly of polys)
      for (const r of poly)
        assert.ok(!r.some(([x], i) => i && Math.abs(x - r[i - 1][0]) > 180));
});

import { threat } from "./app/modes.ts";
test("threats alternate and combine in every finale", () => {
  for (const rounds of [3, 5, 10]) {
    for (const difficulty of [0, 1, 2]) {
      for (let r = 1; r <= rounds; r++) {
        const event = threat(r, rounds, difficulty);
        assert.equal(event.climate, r === rounds || r % 2 === 1);
        assert.equal(event.war, r === rounds || r % 2 === 0);
        assert.equal(event.damage, (r === rounds ? 40 : r % 2 ? 10 : 20) + 10 * difficulty);
      }
    }
  }
});
