import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import {writeFileSync} from 'node:fs'
import {once} from 'node:events'
const {plan,style}=await import(process.env.PLANNER || './bots.mjs')
const [seedId='2026', count='100', output]=process.argv.slice(2)
if(!/^\d+$/.test(seedId)||!/^\d+$/.test(count)||Number(count)<1)throw Error('Expected seed and positive match count')
const proc = spawn('target/tournament', [seedId,count], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
const exited=once(proc,"exit")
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
const rows=[]
for(let match=1;match<=Number(count);match++){
  const [seed]=await read()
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
      // Drop the whole purchase batch for Green or Shield, including input buys.
      const probe=(match-1)%8
      if(process.env.PROBE && acts.some(([id,k,l])=>id===probe&&k==='upgrade'&&l>0)){
        for(let j=acts.length-1;j>=0;j--)if(acts[j][0]===probe)acts.splice(j,1)
      }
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
  const [winner,...data]=await read()
  for(let id=0;id<8;id++)rows.push({match,seed,nation:names[id],style:style(id,seed),score:data[id],population:data[8+id],defence:data[16+id],won:winner===id})
}
proc.stdin.end()
if((await exited)[0]!==0)throw Error('simulation failed')
const groups=(key)=>Object.fromEntries([...new Set(rows.map(r=>r[key]))].map(k=>{
 const entries=rows.filter(r=>r[key]===k)
 return [k,[entries.filter(r=>r.won).length,entries.length]]
}))
const histogram=Array(9).fill(0)
for(let i=0;i<rows.length;i+=8)histogram[rows.slice(i,i+8).filter(r=>!r.population).length]++
const survival=[false,true].map(def=>{
 const entries=rows.filter(r=>!!r.defence===def)
 return [entries.filter(r=>r.population).length,entries.length]
})
if(output)writeFileSync(output,[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n')
console.log(JSON.stringify({seedId,count,average:rows.filter(r=>!r.population).length/Number(count),histogram,survival,nation:groups('nation'),strategy:groups('style')}))
