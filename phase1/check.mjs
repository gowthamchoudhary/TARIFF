import {readFileSync} from 'node:fs'
import {Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction} from '@solana/web3.js'
import * as er from '@magicblock-labs/ephemeral-rollups-sdk'
const json = path => JSON.parse(readFileSync(path,'utf8'))
const idl = json('target/idl/public_counter.json')
const programId = new PublicKey(idl.address)
const payer = Keypair.fromSecretKey(Uint8Array.from(json(process.env.ANCHOR_WALLET)))
const base = new Connection('https://api.devnet.solana.com','confirmed')
const rollup = new Connection('https://devnet-as.magicblock.app/','confirmed')
const [counter] = PublicKey.findProgramAddressSync([Buffer.from('counter')],programId)
const accounts = {
  payer:payer.publicKey,user:payer.publicKey,counter,pda:counter,
  system_program:SystemProgram.programId,owner_program:programId,
  delegation_program:er.DELEGATION_PROGRAM_ID,
  buffer_pda:er.delegateBufferPdaFromDelegatedAccountAndOwnerProgram(counter,programId),
  delegation_record_pda:er.delegationRecordPdaFromDelegatedAccount(counter),
  delegation_metadata_pda:er.delegationMetadataPdaFromDelegatedAccount(counter)
}
const pause = () => new Promise(resolve=>setTimeout(resolve,1000))
function instruction(name,validator){
  const ix = idl.instructions.find(i=>i.name===name)
  const keys = ix.accounts.map(a=>{
    const pubkey = accounts[a.name]
    if(!pubkey) throw Error('Unknown account '+a.name)
    return {pubkey,isSigner:!!a.signer,isWritable:!!a.writable}
  })
  if(validator) keys.push({pubkey:validator,isSigner:false,isWritable:false})
  return new TransactionInstruction({programId,keys,data:Buffer.from(ix.discriminator)})
}
async function send(connection,ix){
  const tx = new Transaction().add(ix)
  const sig = await connection.sendTransaction(tx,[payer])
  console.log(connection.rpcEndpoint,sig)
  for(let i=0;i<60;i++){
    const {value} = await connection.getSignatureStatus(sig)
    if(value?.err) throw Error(JSON.stringify(value.err))
    if(['confirmed','finalized'].includes(value?.confirmationStatus)) return
    await pause()
  }
  throw Error('Confirmation timed out')
}
const response = await fetch(rollup.rpcEndpoint, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"getIdentity"})})
const validator = new PublicKey((await response.json()).result.identity)
const init = instruction('initialize')
const delegate = instruction('delegate',validator)
const increment = instruction('increment')
console.log({program:programId.toBase58(),counter:counter.toBase58(),validator:validator.toBase58(),lamports:await base.getBalance(payer.publicKey)})
if(!process.argv.includes('--run')) process.exit(0)
if(!(await base.getAccountInfo(programId))?.executable) throw Error('Deploy program first')
const state = await base.getAccountInfo(counter)
if(!state) await send(base,init)
if(!state || state.owner.equals(programId)) await send(base,delegate)
async function count(){
  for(let i=0;i<60;i++){
    const account = await rollup.getAccountInfo(counter)
    if(account?.owner.equals(programId)) return account.data.readBigUInt64LE(8)
    await pause()
  }
  throw Error('Counter unavailable on rollup')
}
const before = await count()
await send(rollup,increment)
const after = await count()
console.log({before,after})
if(after!==(before+1n)%1001n) throw Error('Unexpected counter value')
