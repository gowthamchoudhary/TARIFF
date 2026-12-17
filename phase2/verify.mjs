import {Connection,PublicKey} from '@solana/web3.js'
import assert from 'node:assert/strict'
const base=new Connection('https://api.devnet.solana.com','confirmed')
const er=new Connection('https://devnet-as.magicblock.app/','confirmed')
const game=new PublicKey('F8Won85dbFvZLevQ9Vr5zivzddxVQm3ujfUeWsKpAVyU')
const program=new PublicKey('U277dpLfpudKVzniMYiGza15yfSnZAEsUmTV1HoKTCy')
const host=(await base.getAccountInfo(game)).data.subarray(8,40)
const addresses=Array.from({length:10},(_,i)=>PublicKey.findProgramAddressSync([host,Buffer.from([i])],program)[0])
const [b,r]=await Promise.all([base,er].map(c=>c.getMultipleAccountsInfo(addresses)))
for(const [i,row] of r.entries()){
 console.log(i,addresses[i].toBase58(),row?.owner.equals(program),row?.data.equals(b[i].data))
 assert(row?.owner.equals(program))
 if(process.argv.includes('final'))assert(row.data.equals(b[i].data))
}
