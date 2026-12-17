import {readFileSync,writeFileSync} from 'node:fs'
const entries=readFileSync('transactions.jsonl','utf8').trim().split('\n').map(JSON.parse)
const lines=['# TARRRIF Phase 2','', '[Program](https://explorer.solana.com/address/U277dpLfpudKVzniMYiGza15yfSnZAEsUmTV1HoKTCy?cluster=devnet)','']
for (const {rpc,sig,label} of entries){
 const cluster=rpc.includes('magicblock')?'custom&customUrl='+encodeURIComponent(rpc):'devnet'
 lines.push('- ['+label+'](https://explorer.solana.com/tx/'+sig+'?cluster='+cluster+')')
}
const baseReceipts={
 Deployment:'4NhoTztAUBdF4aEcZ4TYQBoagsEhWwk8gx1mjTjfCf9tbkyBz1om9QDQR24tyfJr3B5cBxczaN7gMgr3Wimzie3m',
 Game:'4cjGDxe4BiGhjRVjwNDip56mPJbWRP9Dyv7WfHBWiNzBJ8DU8wdcnb9LQzuFSLFKVTAW1QF26XU58UtaxaE3bbug',
 India:'5HpzyV2xPJPeYjtrc1Gstd7Yg5ph1vhw86bJUTRMj5mYfHB6Zybfa7njbWNUdLnPxPa22oYXnmczb9FbavnSWxwV',
 USA:'4NQPxyf4q14QCZHdMdqKbxa6sXBW1BKs1qEk9tC9iYNdhiCpbFogYY1q5h7rPS68endey1Za4RjKCZGANtnoFPC4'
}
lines.push('','## Devnet receipts','')
for(const [label,sig] of Object.entries(baseReceipts))lines.push('- ['+label+'](https://explorer.solana.com/tx/'+sig+'?cluster=devnet)')
writeFileSync('EXPLORER.md',lines.join('\n')+'\n')
