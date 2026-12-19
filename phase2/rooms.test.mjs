import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto'
import bs58 from 'bs58'
// Exercise read and refusal paths only, without creating billable rooms.
const url=process.env.ROOM_URL||'http://127.0.0.1:8787'
const origin='https://tarrrif-devnet.vercel.app'
function post(body){
 return fetch(url+'/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)})
}
test('health response, CORS and public room API boundaries',async()=>{
 const res=await fetch(url+'/healthz',{headers:{Origin:origin}})
 assert.equal(res.status,200)
 assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin)
 assert.deepEqual(Object.keys(await res.json()).sort(),['active','cap','ok','retrying','workers'])
 assert.equal((await fetch(url+'/healthz',{headers:{Origin:'https://example.org'}})).status,403)
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const wallet=bs58.encode(publicKey.export({type:'spki',format:'der'}).subarray(-32))
 const at=Date.now(),nonce=randomUUID()
 const signature=bs58.encode(sign(null,Buffer.from(['TARRRIF devnet room','invite',wallet,at,nonce].join('\n')),privateKey))
 const body={mode:'solo',wallet,at,nonce,signature}
 const custom=bs58.encode(sign(null,Buffer.from(['TARRRIF devnet room','solo',wallet,at,nonce,5,1].join('\n')),privateKey))
 for(const [rounds,difficulty] of [[5,2],[3,1],[4,1],[5,-1]])assert.equal((await post({...body,signature:custom,rounds,difficulty})).status,401)
 assert.equal((await post(body)).status,401)
 assert.equal((await post({...body,transaction:'invalid'})).status,400)
 assert.equal((await post({...body,at:0})).status,401)
})
