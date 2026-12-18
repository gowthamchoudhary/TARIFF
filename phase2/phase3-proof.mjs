import bs58 from 'bs58'
import {Connection,PublicKey} from '@solana/web3.js'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const lines=file=>readFileSync(file,'utf8').trim().split('\n').map(JSON.parse)
const receipts=lines('phase3.jsonl')
const states=lines('phase3-states.jsonl')
const game=new PublicKey(receipts[0].game)
const program=new PublicKey('U277dpLfpudKVzniMYiGza15yfSnZAEsUmTV1HoKTCy')
const er=new Connection('https://devnet-as.magicblock.app/','confirmed')
const base=new Connection('https://api.devnet.solana.com','confirmed')
const opts={maxSupportedTransactionVersion:0}
const nations=['India','Brazil','USA','Saudi Arabia','China','Australia','Taiwan','Japan']
const history=await er.getSignaturesForAddress(game,{limit:100})
const callbacks=[]
for(const tx of history){
 if(tx.err||receipts.some(x=>x.sig===tx.signature))continue
 const data=await er.getTransaction(tx.signature,opts)
 const logs=data?.meta?.logMessages??[]
 if(logs.some(s=>s.includes('ReceivePairs')))console.log('Oracle callback',tx.signature)
 const round=Number(logs.join(' ').match(/VRF ready for round (\d)/)?.[1])
 if(round){
 assert(logs.some(s=>s.includes('Instruction: ReceivePairs')))
 assert(logs.some(s=>s.includes(program.toBase58()+' success')))
 const invocation=data.meta.innerInstructions.flatMap(x=>x.instructions).find(x=>data.transaction.message.staticAccountKeys[x.programIdIndex].equals(program))
 const bytes=Buffer.from(bs58.decode(invocation.data))
 assert.equal(bytes.length,41)
 assert.equal(bytes.subarray(0,8).toString('hex'),'81176efbbcc3aa82')
 assert.equal(bytes[40],round)
 const rows=states.find(s=>s.phase===2&&s.round===round-1).nations
 const live=rows.filter(n=>n.pop>0).map(n=>n.id)
 for(let i=live.length-1;i>0;--i){
 const word=bytes.readUInt32LE(8+4*(live.length-1-i))
 const j=Math.floor(word*(i+1)/4294967296)
 ;[live[i],live[j]]=[live[j],live[i]]
 }
 const expected=Array(8).fill(255)
 for(let i=1;i<live.length;i+=2){expected[live[i]]=live[i-1];expected[live[i-1]]=live[i]}
 console.log('Reconstructed pairs',round,expected)
 const start=states.find(s=>s.phase===1&&s.round===round)
 if(start)assert.deepEqual(expected,start.pairs[round-2])
 callbacks.push({label:'VRF callback '+round,sig:tx.signature,slot:tx.slot,rpc:er.rpcEndpoint,round})
 }
}
if(process.argv.includes('probe'))process.exit()
assert.equal(callbacks.length,2)
const last=states.at(-1)
for(const r of [1,2,3]){
 const a=states.find(s=>s.round===r&&s.phase===1)
 const b=states.find(s=>s.round===r&&s.phase===2)
 assert.equal(a.results-a.end,60)
 assert(b.now>=a.end)
 const next=states.find(s=>s.round===r+1&&s.phase===1)
 assert((next?next.end-120:last.now)>=a.results)
 assert(slotFor('start '+r)<slotFor('strike '+r))
}
function slotFor(label){
 const sig=receipts.find(r=>r.label===label)?.sig
 const row=history.find(t=>t.signature===sig)
 assert(row&&!row.err,label)
 return row.slot
}
assert.equal(last.phase,3)
for(const c of callbacks){
 assert(slotFor('VRF request '+c.round)<=c.slot&&c.slot<slotFor('start '+c.round))
 const before=states.find(s=>s.round===c.round&&s.phase===1)
 const after=states.find(s=>s.round===c.round&&s.phase===2)
 assert.deepEqual(before.pairs,after.pairs)
 assert.deepEqual(before.pairs[c.round-2],last.pairs[c.round-2])
}
const accounts=await base.getAccountInfo(game)
const host=accounts.data.subarray(8,40)
const addresses=Array.from({length:10},(_,i)=>PublicKey.findProgramAddressSync([host,Buffer.from([i])],program)[0])
const [dev,roll]=await Promise.all([base,er].map(c=>c.getMultipleAccountsInfo(addresses)))
assert(dev.every((v,i)=>v.data.equals(roll[i].data)))
const g=dev[8].data
assert.equal(g[41],3)
assert.deepEqual(Array.from(g.subarray(92,108)),last.pairs.flat())
const scores=nations.map((_,i)=>{
 const n=dev[i].data,pop=n.readUInt16LE(132)
 if(!pop)return 0
 let value=Number(n.readBigUInt64LE(108))+5*pop+500*n[134]
 for(let j=0;j<4;j++){
 let price=dev[9].data.readUInt16LE(40+2*j)
 for(let k=0;k<n.readUInt32LE(116+j*4);k++){price=Math.max(10,price-5);value+=price}
 }
 assert.equal(value,Number(g.readBigUInt64LE(108+i*8)))
 return value
})
assert.deepEqual(scores,last.scores)
assert.equal(g[172],scores.indexOf(Math.max(...scores)))
console.log('Verified winner',nations[g[172]],scores)
const [settlement]=await base.getSignaturesForAddress(game,{limit:1})
assert(!settlement.err)
const link=({label,sig,rpc})=>'['+label+'](https://explorer.solana.com/tx/'+sig+'?cluster='+(rpc===er.rpcEndpoint?'custom&customUrl='+encodeURIComponent(rpc):'devnet')+')'
const report=['# Phase 3 match on MagicBlock Asia','',
 '[Program](https://explorer.solana.com/address/'+program+'?cluster=devnet) / [Game](https://explorer.solana.com/address/'+game+'?cluster=devnet)',
 '',link({label:'Program upgrade',sig:'3kSh12KLr2XRuaaCVF2Q3hWAdeRTpd7AfbboKUBdDLhtUY7vDn3Ad3359SQwFL2KaW5SUaYsFzaXVuJsgPztg6Bo'}),'',
 '## Final standings','', 'Nation | Population | Cash | Score','---|---:|---:|---:']
for(const [i,n] of last.nations.entries())report.push(nations[i]+' | '+n.pop+' | '+n.cash+' | '+scores[i])
report.push('','Winner **'+nations[g[172]]+'**. All ten accounts matched the rollup byte for byte. Scores were independently recomputed from devnet by selling each unit in sequence.','','## War draws','')
for(const [i,p] of last.pairs.entries()){
 const pairs=p.map((j,k)=>j===255?nations[k]+' unpaired':k<j?nations[k]+' vs '+nations[j]:null).filter(Boolean)
 report.push('Round '+(i+2)+' / '+pairs.join(', '),'')
}
report.push('## Transactions','')
for(const r of receipts){
 report.push('- '+link(r))
 if(r.label.startsWith('VRF request'))report.push('- '+link(callbacks.find(c=>c.round===Number(r.label.at(-1)))))
}
report.push('- '+link({label:'Game settlement on devnet',sig:settlement.signature}),'')
writeFileSync('PHASE3.md',report.join('\n'))
