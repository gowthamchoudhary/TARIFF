import {Transaction} from '@solana/web3.js'
import assert from 'node:assert/strict'
process.env.TARRRIF_MATCH ||= 'match3'
const {rollup,ix,payer,host,read}=await import('./round.mjs')
const s=await read()
assert.equal(s.phase,1)
for(const name of ['start','strike','request_pairs','finish']){
 const tx=new Transaction().add(ix(name))
 const sim=await rollup.simulateTransaction(tx,[payer,host])
 const code=sim.value.err?.InstructionError?.[1]?.Custom
 console.log(name,code)
 assert.equal(code,name==='request_pairs'?6000:6004)
}
