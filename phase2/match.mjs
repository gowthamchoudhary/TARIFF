import assert from 'node:assert/strict'
import {appendFileSync} from 'node:fs'

process.env.TARRRIF_MATCH ||= 'match3'
const log=process.env.TARRRIF_RECEIPTS ||= 'phase3.jsonl'
const {setup,send,ix,read,base,rollup,payer,host,second,pdas,programId,india,usa,fill,offer,sleep}=await import('./round.mjs')
const mode=process.argv[2]
if(mode==='setup')await setup()
if(mode==='read')console.log(JSON.stringify(await read()))
const seats=Array.from({length:8},(_,i)=>i)
const execute=(label,instructions,signers=[payer,host])=>send(rollup,label,instructions,signers)
const roundIx=(name,r)=>execute(name+' '+r,[ix(name)])
const buyFour=(who,g)=>Array.from({length:4},()=>ix('trade',who,[g,1]))
async function until(key){
 for(;;){
 const state=await read(),left=state[key]-state.now
 if(left<=0)return
 console.log('Round',state.round,key,left,'seconds remaining')
 await sleep(Math.min(30000,left*1000+150))
 }
}
async function moves(s){
 const [a,,b]=s.nations
 if(s.round===1){
 if(!a.rate)await execute('India feeds and posts offers',[ix('feed',india),ix('tariff',india,[2,25]),offer(1,4,50),offer(3,1,40)],[payer])
 const updated=await read()
 if(updated.nations[0].locked[0])await execute('USA fills energy order',[fill(25)],[payer,second])
 if(!a.green)await execute('India green',[ix('upgrade',india,[1])],[payer])
 }else if(s.round===2){
 if(!a.shield)await execute('India shield',[...buyFour(india,2),ix('upgrade',india,[2])],[payer])
 if(!b.green)await execute('USA green',[ix('upgrade',usa,[1])],[payer,second])
 }else{
 if(a.pop&&!a.tech)await execute('India tech',[...buyFour(india,3),ix('upgrade',india,[0])],[payer])
 if(b.pop&&!b.shield)await execute('USA shield',[...buyFour(usa,2),ix('upgrade',usa,[2])],[payer,second])
 }
}
async function draw(s){
 const target=s.round+1
 if(!s.pending)await execute('VRF request '+target,[ix('request_pairs')])
 for(let i=0;i<90;i++){
 const next=await read()
 if(next.ready){
 assert.equal(next.pending,target)
 console.log('VRF fulfilled',target,'seconds before next round',next.results-next.now)
 return
 }
 await sleep(1000)
 }
 throw Error('VRF pending, inspect oracle before continuing')
}
function snapshot(s){
 console.log('State',JSON.stringify(s))
 appendFileSync(process.env.TARRRIF_STATES || 'phase3-states.jsonl',JSON.stringify(s)+'\n')
}
async function play(){
 const accounts=await rollup.getMultipleAccountsInfo(pdas)
 assert(accounts.every(a=>a?.owner.equals(programId)))
 assert.equal(accounts[8].data.length,224)
 for(;;){
 const s=await read()
 if(s.phase===3){snapshot(s);break}
 if(s.phase===0){await roundIx('start',1);continue}
 if(s.phase===2){
 if(s.round<3)await draw(s)
 await until('results')
 if(s.round===3)await roundIx('finish',3)
 else await roundIx('start',s.round+1)
 continue
 }
 assert.equal(s.phase,1)
 snapshot(s)
 assert.equal(s.results-s.end,60)
 if(s.round>1){
 const p=s.pairs[s.round-2]
 for(const i of seats)if(p[i]!==255){assert.equal(p[p[i]],i);assert.notEqual(i,p[i])}
 }
 if(s.now<s.end)await moves(s)
 await until('end')
 await roundIx('strike',s.round)
 const after=await read()
 assert.deepEqual(after.pairs,s.pairs)
 assert(after.nations.every(a=>a.locked.every(q=>!q)))
 snapshot(after)
 }
}
async function settle(){
 const s=await read()
 assert.equal(s.phase,3)
 for(const i of [...seats,9,8]){
 const [b,r]=await Promise.all([base,rollup].map(c=>c.getAccountInfo(pdas[i])))
 if(!b.data.equals(r.data))await execute('settle '+i,[ix('settle',{pda:pdas[i]},[i])],[host])
 }
 for(let i=0;i<20;i++){
 const [b,r]=await Promise.all([base,rollup].map(c=>c.getMultipleAccountsInfo(pdas)))
 if(b.every((a,i)=>a.data.equals(r[i].data))){console.log('All ten PDAs match devnet');return}
 await sleep(3500)
 }
 throw Error('Settlement still pending')
}
if(mode==='play')await play()
if(mode==='settle')await settle()
