import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plan, style } from './bots.mjs'

function game() {
  return {
    round: 1,
    prices: [50, 50, 50, 50],
    nations: Array.from({ length: 8 }, (_, id) => ({
      bot: true,
      pop: 100,
      cash: 1000,
      tech: 0,
      green: 0,
      shield: 0,
      tariffs: Array(8).fill(0),
      offers: [],
      goods: [0, 1, 2, 3].map((g) => (g === id >> 1 ? 10 : 0)),
    })),
  }
}
test('never act for claimed or eliminated seats', () => {
  const s = game()
  s.nations[1].bot = false
  s.nations[5].pop = 0
  for (let r = 1; r <= 3; r++) {
    s.round = r
    for (let t = 0; t < 8; t++)
      for (const [id] of plan(s, t, 0)) assert(![1, 5].includes(id))
  }
})
test('one seller per slot, observed tariff protected, no expensive fill', () => {
  const s = game()
  const buyer = s.nations[4]
  buyer.bot = false
  buyer.offers = [[0, 2, 60]]
  buyer.tariffs.fill(10)
  assert.deepEqual(
    plan(s, 2, 0).filter((x) => x[1] === 'fill'),
    [[0, 'fill', 4, 0, 10]],
  )
  buyer.tariffs.fill(25)
  assert(!plan(s, 2, 0).some((x) => x[1] === 'fill'))
})
test('builders prepare the correct defence for each threat', () => {
  const s = game()
  for (const [round, level] of [
    [1, 1],
    [2, 2],
    [3, 2],
  ]) {
    s.round = round
    const orders = plan(s, 3, 0).filter((x) => x[0] === 0)
    assert.deepEqual(orders.at(-1), [0, 'upgrade', level])
    assert.equal(orders.length, 5)
  }
})
test('rotate styles and respect the market bid cap', () => {
  const s = game()
  assert.deepEqual(
    [0, 1, 2].map((seed) => style(0, seed)),
    ['Builder', 'Trader', 'Hoarder'],
  )
  s.prices[3] = 90
  assert(!plan(s, 6, 0).some(([, a, g]) => a === 'trade' && g === 3))
  s.prices[3] = 85
  assert(plan(s, 6, 0).some(([, a, g]) => a === 'trade' && g === 3))
})
test('multiple bot bids account for earlier buys in the same window', () => {
  const s = game()
  s.prices[3] = 85
  const buys = plan(s, 6, 0).filter(([,k,g])=>k==='trade' && g===3)
  assert.equal(buys.length,4)
  assert.equal(s.prices[3],85)
})
test('Green upgrade checks the price of the fourth unit', () => {
  const s=game()
  s.nations.slice(1).forEach(n=>{n.bot=false})
  s.prices[1]=150
  assert(!plan(s,3,0).some(([id])=>id===0))
  s.prices[1]=145
  assert(plan(s,3,0).some(([id,k])=>id===0&&k==='upgrade'))
})
