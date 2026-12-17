import {Connection} from '@solana/web3.js'
import {readFileSync} from 'node:fs'
const receipts=readFileSync('transactions.jsonl','utf8').trim().split('\n').map(JSON.parse)
for(const item of receipts.filter(x=>x.rpc.includes('magicblock')&&!x.label.startsWith('commit'))){
 const c=new Connection(item.rpc,'confirmed')
 const result=await c.getTransaction(item.sig,{maxSupportedTransactionVersion:0})
 console.log(item.label,result?.slot,result?.meta?.err,result?.transaction.signatures.length)
}
