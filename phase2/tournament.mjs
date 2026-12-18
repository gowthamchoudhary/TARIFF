import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { plan, style } from './bots.mjs'
const proc = spawn('target/tournament', [], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]()
const read = async () =>
  JSON.parse(
    '[' +
      (await lines.next()).value
        .replace(/[\[\],]/g, ' ')
        .trim()
        .split(/\s+/)
        .join(',') +
      ']',
  )
const names = [
  'India',
  'Brazil',
  'USA',
  'Saudi Arabia',
  'China',
  'Australia',
  'Taiwan',
  'Japan',
]
console.log(
  '| Match | Winner | Style | Score | Eliminated |\n|---|---|---|---|---|',
)
for (let seed = 0; seed < 10; seed++) {
  for (let round = 1; round <= 3; round++)
    for (let beat = 0; beat < 8; beat++) {
      const prices = await read(),
        nations = []
      for (let i = 0; i < 8; i++) {
        const [cash, pop, a, b, c, d, tech, green, shield, ...rest] =
          await read()
        nations.push({
          bot: true,
          cash,
          pop,
          goods: [a, b, c, d],
          tech,
          green,
          shield,
          tariffs: rest.slice(0, 8),
          offers: [8, 11, 14].map((x) => rest.slice(x, x + 3)),
        })
      }
      const acts = plan({ prices, nations, round }, beat, seed)
      proc.stdin.write(
        acts
          .map(([i, k, ...args]) =>
            [
              i,
              ['trade', 'tariff', 'offer', 'fill', 'feed', 'upgrade'].indexOf(
                k,
              ),
              ...args,
            ].join(','),
          )
          .join(';') + '\n',
      )
    }
  const [winner, score, ...pop] = await read()
  console.log(
    '|',
    seed + 1,
    '|',
    names[winner],
    '|',
    style(winner, seed),
    '|',
    score,
    '|',
    names.filter((_, i) => !pop[i]).join(', ') || 'None',
    '|',
  )
}
