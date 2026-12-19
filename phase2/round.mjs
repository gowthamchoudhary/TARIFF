import {readFileSync} from 'node:fs'
import {Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction} from '@solana/web3.js'
import * as er from '@magicblock-labs/ephemeral-rollups-sdk'
const json = path => JSON.parse(readFileSync(path,'utf8'))
const idl = json(process.env.TARRRIF_IDL || '../phase4/app/idl.json')
const programId = new PublicKey(idl.address)
const payer = Keypair.fromSecretKey(Uint8Array.from(json(process.env.ANCHOR_WALLET)))
const base = new Connection(process.env.DEVNET_RPC || 'https://api.devnet.solana.com','confirmed')
const rollup = new Connection('https://devnet-as.magicblock.app/','confirmed')
import {appendFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const load = name=>Keypair.fromSecretKey(Uint8Array.from(json('target/deploy/'+name+'-keypair.json')))
const host=load(process.env.TARRRIF_MATCH || 'match'), second=process.env.TARRRIF_KEEPER ? null : load('player2')
const ids=Array.from({length:10},(_,i)=>i)
const pdas=ids.map(i=>PublicKey.findProgramAddressSync([host.publicKey.toBuffer(),Buffer.from([i])],programId)[0])
const game=pdas[8],market=pdas[9]
const validator=new PublicKey((await (await fetch(rollup.rpcEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getIdentity'})})).json()).result.identity)
const common={program_identity:PublicKey.findProgramAddressSync([Buffer.from('identity')],programId)[0],payer:payer.publicKey,host:host.publicKey,game,market,system_program:SystemProgram.programId,
  magic_context:er.MAGIC_CONTEXT_ID,magic_program:er.MAGIC_PROGRAM_ID,
  ...Object.fromEntries(pdas.slice(0,8).map((p,i)=>['n'+i,p]))}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function ix(name,accounts={},bytes=[]){
 const def=idl.instructions.find(x=>x.name===name)
 const map={...common,...accounts}
 const keys=def.accounts.map(a=>{
 const pubkey=map[a.name]??(a.address&&new PublicKey(a.address))
 assert(pubkey,'Missing '+a.name)
 return {pubkey,isSigner:!!a.signer,isWritable:!!a.writable}
 })
 if(name==='delegate')keys.push({pubkey:validator,isSigner:false,isWritable:false})
 return new TransactionInstruction({programId,keys,data:Buffer.from([...def.discriminator,...bytes])})
}
async function send(c,label,instructions,signers=[payer]){
 const t=new Transaction().add(...instructions)
 const sig=await c.sendTransaction(t,signers)
 const entry={label,rpc:c===base?'devnet':c.rpcEndpoint,sig,game:game.toBase58()}
 console.log(label,sig)
 appendFileSync(process.env.TARRRIF_RECEIPTS || 'transactions.jsonl',JSON.stringify(entry)+'\n')
 for(let i=0;i<90;i++){
 const {value:s}=await c.getSignatureStatus(sig)
 if(s?.err)throw Error(JSON.stringify(s.err))
 if(['confirmed','finalized'].includes(s?.confirmationStatus))return
 await sleep(550)
 }
 throw Error('Timeout '+label)
}
function u32(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
function delegate(i){
 const p=pdas[i]
 return ix('delegate',{pda:p,owner_program:programId,delegation_program:er.DELEGATION_PROGRAM_ID,
 buffer_pda:er.delegateBufferPdaFromDelegatedAccountAndOwnerProgram(p,programId),
 delegation_record_pda:er.delegationRecordPdaFromDelegatedAccount(p),
 delegation_metadata_pda:er.delegationMetadataPdaFromDelegatedAccount(p)},[i])
}
async function setup(){
 if(!await base.getAccountInfo(game))await send(base,'create',[ix('create')],[payer,host])
 const rows=await base.getMultipleAccountsInfo(pdas)
 for(let i=0;i<8;i++){
 if(rows[i])continue
 const player=i===2?second:payer
 const alias=Buffer.from(i===0?'Indigo':i===2?'Copper':'Bot '+i)
 await send(base,'join '+i,[ix('join',{nation:pdas[i],player:player.publicKey},[i,...u32(alias.length),...alias,Number(i!==0&&i!==2)])],i===2?[payer,host,second]:[payer,host])
 }
 for(const i of ids){
 if(rows[i]?.owner.equals(er.DELEGATION_PROGRAM_ID))continue
 await send(base,'delegate '+i,[delegate(i)],[payer,host])
 }
}
const india={owner:payer.publicKey,nation:pdas[0]}
const usa={owner:second?.publicKey,nation:pdas[2]}
const fill=max=>ix('fill',{owner:second?.publicKey,seller:pdas[2],buyer:pdas[0]},[0,max])
const offer=(good,q,p)=>ix('offer',india,[good,...u32(q),...u32(p)])
const clock=new PublicKey('SysvarC1ock11111111111111111111111111111111')
async function read(c=rollup){
 const rows=await c.getMultipleAccountsInfo([...pdas,clock])
 const g=rows[8].data
 const nations=rows.slice(0,8).map(({data:d})=>({
 bot:!d.subarray(40,72).some(Boolean),tariffs:[...d.subarray(73,81)],offers:[81,90,99].map(x=>[d[x],d.readUInt32LE(x+1),d.readUInt32LE(x+5)]),
 id:d[72],cash:Number(d.readBigUInt64LE(108)),goods:[0,1,2,3].map(i=>d.readUInt32LE(116+4*i)),
 pop:d.readUInt16LE(132),tech:d[134],shield:d[136],green:d[135],locked:[0,1,2].map(i=>d.readUInt32LE(82+i*9)),rate:d[75]}))
 const extra=g.length>=173?{
 pending:g[58],ready:!!g[59],pairs:[Array.from(g.subarray(92,100)),Array.from(g.subarray(100,108))],
 scores:ids.slice(0,8).map(i=>Number(g.readBigUInt64LE(108+8*i))),winner:g[172],
 prices:[0,1,2,3].map(i=>rows[9].data.readUInt16LE(40+i*2))
 }:{}
 return {...extra,total:g[193]||3,difficulty:g[193]?g[194]:1,round:g[40],phase:g[41],end:Number(g.readBigInt64LE(42)),results:Number(g.readBigInt64LE(50)),now:Number(rows[10].data.readBigInt64LE(32)),nations}
}
async function play(){
 let s=await read()
 if(!s.phase){
 await send(rollup,'start',[ix('start')],[payer,host])
 s=await read()
 }
 console.log('Round',s.round,'seconds remaining',s.end-s.now,s.nations[0],s.nations[2])
 if(s.phase===1&&s.now<s.end){
 if(!s.nations[0].rate){
 await send(rollup,'India feed, market, tariff and offers',[ix('feed',india),ix('trade',india,[2,1]),ix('trade',india,[2,0]),ix('tariff',india,[2,25]),offer(1,4,50),offer(3,1,40)])
 }
 s=await read()
 if(s.nations[0].locked[0]){
 const t=new Transaction().add(fill(10))
 const sim=await rollup.simulateTransaction(t,[payer,second])
 console.log('max_tariff 10 simulation',sim.value.err)
 assert.equal(sim.value.err?.InstructionError?.[1]?.Custom,6003)
 await send(rollup,'USA fill at 25',[fill(25)],[payer,second])
 }
 s=await read()
 if(!s.nations[0].green)await send(rollup,'India Green',[ix('upgrade',india,[1])])
 s=await read()
 console.log('Before strike',s.nations[0],s.nations[2])
 }
 while(s.phase===1&&s.now<s.end){
 console.log('Trading seconds left',s.end-s.now)
 await sleep(Math.min(20000,(s.end-s.now)*1000+500))
 s=await read()
 }
 if(s.phase===1)await send(rollup,'climate strike',[ix('strike')],[payer,host])
 s=await read()
 console.log('Result',JSON.stringify(s))
 assert.deepEqual(s.nations.map(n=>n.pop),[101,80,80,80,80,80,80,80])
 assert.deepEqual(s.nations.map(n=>n.cash),[850,1000,1150,1000,1000,1000,1000,1000])
 assert.deepEqual(s.nations[0].locked,[0,0,0])
 assert.deepEqual(s.nations[0].goods,[8,0,0,0])
 assert.deepEqual(s.nations[2].goods,[0,6,0,0])
 assert.equal(s.phase,2)
}
console.log('Game',game.toBase58(),'India',pdas[0].toBase58(),'USA',pdas[2].toBase58())
export {delegate,setup,send,ix,read,base,rollup,payer,host,second,game,pdas,programId,idl,india,usa,fill,offer,sleep}
if(!process.env.TARRRIF_MATCH){
if(process.argv.includes('setup'))await setup()
if(process.argv.includes('play'))await play()
if(process.argv.includes('read'))console.log(JSON.stringify(await read()))
if(process.argv.includes('commit')){
 const s=await read()
 assert.equal(s.phase,2)
 for(const i of [0,2,1,3,4,5,6,7,9,8])await send(rollup,'commit '+i,[ix('settle',{pda:pdas[i]},[i])],[host])
}
if(process.argv.includes('probe')){
 const tx=new Transaction().add(ix('settle',{pda:pdas[0]},[0]))
 const simulation=await rollup.simulateTransaction(tx,[host])
 console.log(simulation.value.err,simulation.value.logs.slice(-9))
}
if(process.argv.includes('final')){
 let s=await read()
 assert.equal(s.phase,2)
 while(s.now<s.results){await sleep(1000*(s.results-s.now)+500);s=await read()}
 const t=new Transaction().add(ix('feed',india))
 const sim=await rollup.simulateTransaction(t,[payer])
 assert.equal(sim.value.err?.InstructionError?.[1]?.Custom,6004)
 console.log('Trading closed, results window elapsed',s.now,s.results)
}
}
