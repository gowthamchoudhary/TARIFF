import { award } from './trophy.mjs'
import { instructions, style } from './bots.mjs'
import { Keypair, PublicKey } from '@solana/web3.js'
import { writeFileSync, readFileSync, existsSync, renameSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
const arg = (key, fallback) => {
  const i = process.argv.indexOf('--' + key)
  return i < 0 ? fallback : Number(process.argv[i + 1])
}
const managed = process.env.ROOM_FILE
const status = (state) => process.send?.({state})
if(managed) process.on('disconnect',()=>process.exit(1))
const demo = process.argv.includes('--demo'),
  privateRun = process.argv.includes('--practice'),
  file = managed || (privateRun ? 'target/practice.json' : 'target/current-match.json')
let config
function save() {
  writeFileSync(file + '.tmp', JSON.stringify(config), { mode: 0o600 })
  renameSync(file + '.tmp', file)
}
if (process.argv[2] === 'new') {
  const name = 'match-' + randomUUID()
  const trade = arg('trade', demo ? 60 : 120),
    results = arg('results', demo ? 15 : 60),
    min = arg('players', demo ? 1 : 2),
    wait = arg('wait', 15)
  for (const [value, lo, hi] of [
    [trade, 1, 1800],
    [results, 1, 600],
    [min, 1, 8],
    [wait, 0, 3600],
  ])
    if (!Number.isInteger(value) || value < lo || value > hi)
      throw Error('Invalid match settings')
  const rounds=arg('rounds',3),difficulty=arg('difficulty',1)
  if(![3,5,10].includes(rounds)||![0,1,2].includes(difficulty))throw Error('Invalid match mode')
  config = {
    rounds, difficulty,
    name,
    trade,
    results,
    min,
    wait,
    seed: arg('seed', Math.floor(Math.random() * 24)),
  }
  writeFileSync(
    'target/deploy/' + name + '-keypair.json',
    JSON.stringify(Array.from(Keypair.generate().secretKey)),
    { flag: 'wx', mode: 0o600 },
  )
  save()
} else if (process.argv[2] === 'resume' && existsSync(file))
  config = JSON.parse(readFileSync(file))
else
  throw Error(
    'Use new [--demo] [--trade 120 --results 60 --players 2 --wait 15] or resume',
  )
const { name, trade, results, min, wait, seed = 0 } = config
process.env.TARRRIF_MATCH = name
process.env.TARRRIF_KEEPER = '1'
process.env.TARRRIF_RECEIPTS = 'target/' + name + '.jsonl'
const {
  delegate,
  ix,
  send,
  read,
  base,
  rollup,
  payer,
  host,
  game,
  pdas,
  programId,
  sleep,
} = await import('./round.mjs')
const directory = PublicKey.findProgramAddressSync(
  [Buffer.from('lobby'), payer.publicKey.toBuffer()],
  programId,
)[0]
const run = (label, list, signers = [payer, host]) =>
  send(rollup, label, list, signers)
async function setup() {
  const rows = await base.getMultipleAccountsInfo(pdas)
  if (!rows[8]) await send(base, 'create', [ix('create')], [payer, host])
  // Batch small setup instructions to limit devnet requests. A restart skips
  // initialized or already delegated accounts, even after partial setup.
  const joins=[]
  for(let i=0;i<8;i++){
    if(rows[i])continue
    const b=Buffer.from(style(i,seed)+' '+(i+1))
    joins.push(ix('join',{player:payer.publicKey,nation:pdas[i]},[i,b.length,0,0,0,...b,1]))
  }
  while(joins.length)await send(base,'seat bots',joins.splice(0,4),[payer,host])
  const delegates=[]
  for(let i=0;i<10;i++){
    if(!rows[i]||rows[i].owner.equals(programId)) delegates.push(delegate(i))
  }
  while(delegates.length)await send(base,'delegate',delegates.splice(0,2),[payer,host])
  for (let i = 0; i < 60; i++) {
    const active = await rollup.getMultipleAccountsInfo(pdas)
    if (active.every((a) => a?.owner.equals(programId))) break
    if(i===59)throw Error("Rollup delegation pending")
    await sleep(1000)
  }
  const lengths = Buffer.alloc(4)
  lengths.writeUInt16LE(trade)
  lengths.writeUInt16LE(results, 2)
  const rounds=config.rounds??3, difficulty=config.difficulty??1
  const state=await read()
  const setup=[ix('configure', {}, lengths)]
  if(state.total!==rounds||state.difficulty!==difficulty)setup.push(ix('select_mode',{},[rounds,difficulty]))
  await run('configure', setup)
  const confirmed=await read()
  if(confirmed.total!==rounds||confirmed.difficulty!==difficulty)throw Error('Match settings not confirmed')
  if (!privateRun && !managed)
    await send(base, 'announce', [ix('announce', { directory })], [payer, host])
  config.open = true
  save()
}
if (!config.open) {
  if ((await base.getBalance(payer.publicKey)) < 100000000)
    throw Error('Fund keeper with devnet SOL')
  await setup()
}
console.log('Lobby ready ?host=' + host.publicKey.toBase58(), trade, results)
let deadline=config.deadline, last=config.last??-1
for (;;) {
  try {
    const s = await read()
    status(['waiting','in progress','in progress','settling'][s.phase])
    if (!s.phase) {
      const n = (await rollup.getMultipleAccountsInfo(pdas.slice(0, 8))).filter(
        (a) => a?.data.subarray(40, 72).some(Boolean),
      ).length
      if ((privateRun || n >= min) && deadline===undefined){
        deadline = s.now + wait
        config.deadline=deadline
        save()
      }
      if (deadline !== undefined && s.now >= deadline)
        await run('start 1', [ix('start')])
      else await sleep(1500)
    } else if (s.phase === 1) {
      if (s.now >= s.end) await run('strike ' + s.round, [ix('strike')])
      else {
        const beat = Math.min(7, Math.floor(8 * (1 - (s.end - s.now) / trade)))
        const tick = s.round * 8 + beat
        if (tick > last) {
          last = tick
          if(managed){config.last=tick;save()}
          const moves = instructions(s, beat, seed, { ix, pdas, host })
          // Split by actor so one stale offer cannot roll back another bot.
          const batches = []
          for (const move of moves) {
            const seat = move.keys.at(-1).pubkey.toBase58()
            if (!batches.length || batches.at(-1).seat !== seat)
              batches.push({ seat, list: [] })
            batches.at(-1).list.push(move)
          }
          const execute = async ({ list }, j) => {
              try {
                await run('bot-' + s.round + '-' + beat + '-' + j, list)
              } catch (e) {
                console.error(
                  'Bot skipped',
                  s.round,
                  beat,
                  j,
                  e.message.slice(0, 180),
                )
              }
            }
          // Submit buys in quote order. Offers and non-market actions are independent.
          if ([3, 4, 6, 7].includes(beat)) {
            for (let i = 0; i < batches.length; i += 3) {
              const list = batches.slice(i, i + 3).flatMap(batch => batch.list)
              await execute({ list }, i)
            }
          } else await Promise.all(batches.map(execute))
        }
        await sleep(Math.min(1500, trade * 50))
      }
    } else if (s.phase === 2) {
      const needsDraw=s.round<s.total && (s.round+1===s.total || (s.round+1)%2===0)
      if (needsDraw && !s.pending)
        await run('VRF ' + (s.round + 1), [ix('request_pairs')])
      else if (s.now < s.results || (needsDraw && !s.ready)) await sleep(800)
      else if (s.round === s.total) await run('finish', [ix('finish')])
      else await run('start ' + (s.round + 1), [ix('start')])
    } else if (s.phase === 3) {
      console.log('Winner', s.winner, s.scores)
      const [b, r] = await Promise.all(
        [base, rollup].map((c) => c.getMultipleAccountsInfo(pdas)),
      )
      const pending = [0, 1, 2, 3, 4, 5, 6, 7, 9, 8].filter(
        (i) => !b[i].data.equals(r[i].data),
      )
      if (!pending.length) {
        console.log('Verified settlement', game.toBase58())
        await award({ base, payer, game, pdas, send })
        break
      }
      for (const i of pending)
        await run('settle ' + i, [ix('settle', { pda: pdas[i] }, [i])], [host])
      await sleep(10000)
    }
  } catch (e) {
    status('retrying')
    console.error(e.message.slice(0,200))
    await sleep(3000)
  }
}
// The IPC disconnect listener keeps a fork alive even after the loop finishes.
// Signal success only after all accounts and the one-time award were verified.
if (managed) process.exit(0)
