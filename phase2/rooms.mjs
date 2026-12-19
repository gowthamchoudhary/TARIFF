import {fork} from 'node:child_process'
import {createServer} from 'node:http'
import {verify,randomUUID} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs'
import {Keypair, PublicKey} from '@solana/web3.js'
import bs58 from 'bs58'

const env=process.env
const setting=(name,fallback,min,max)=>{
 const n=Number(env[name]??fallback)
 if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid '+name)
 return n
}
const cap=setting('ROOM_CAP',3,1,20), limit=setting('DAILY_ROOMS',24,1,500)
const trade=setting('TRADE',60,1,1800),results=setting('RESULTS',15,1,600)
const ttl=setting('WAITING_MINUTES',15,2,120)*60000
const directory='target/rooms', file=directory+'/index.json'
mkdirSync(directory,{recursive:true,mode:0o700})
mkdirSync('target/deploy',{recursive:true,mode:0o700})
let address
try{
 address=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(env.ANCHOR_WALLET,'utf8')))).publicKey.toBase58()
}catch{
 console.error('Missing or invalid devnet keeper wallet. Check the secret mount.')
 process.exit(1)
}
console.log('NEXT_PUBLIC_KEEPER='+address)
if(process.argv.includes('--address'))process.exit(0)
const origins=(env.ORIGINS||'https://tarrrif-devnet.vercel.app').split(',')
const attempts=new Map()
let windowStart=Date.now(), requests=0
function throttled(req){
 if(Date.now()-windowStart>=60000){attempts.clear();requests=0;windowStart=Date.now()}
 const ip=env.TRUST_CLOUDFLARE==='1'?req.headers['cf-connecting-ip']||req.socket.remoteAddress:req.socket.remoteAddress
 if(++requests>40)return true
 const n=1+(attempts.get(ip)||0)
 attempts.set(ip,n)
 return n>(env.TRUST_CLOUDFLARE==='1'?8:20)
}
const data=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{rooms:[],created:[]}
const children=new Map()
const active=r=>!['finished','expired'].includes(r.state)
const count=()=>data.rooms.filter(active).length
function store(path,value){
 writeFileSync(path+'.new',JSON.stringify(value),{mode:0o600})
 renameSync(path+'.new',path)
}
const save=()=>store(file,data)
function log(room,event){
 console.log(JSON.stringify({time:new Date().toISOString(),room:room.id,event}))
}
function update(r,state){
 if(r.state===state)return
 r.state=state;r.changed=Date.now();save();log(r,state)
}
let stopping=false
function launch(r){
 if(!active(r)||children.has(r.id)||stopping)return
 const worker=fork('keeper.mjs',['resume'],{env:{...env,ROOM_FILE:directory+'/'+r.id+'.json'},silent:true})
 children.set(r.id,worker)
 let heartbeat=Date.now()
 const watchdog=setInterval(()=>{
  if(Date.now()-heartbeat>180000)worker.kill('SIGKILL')
 },10000)
 worker.on('message',({state})=>{
  heartbeat=Date.now()
  if(!active(r))return
  if(state==='waiting'&&!r.opened){r.opened=heartbeat;save()}
  if(state==='in progress'||state==='settling')r.started=true
  update(r,state)
 })
 worker.stdout.on('data',buf=>log(r,buf.toString().trim().slice(0,180)))
 worker.stderr.on('data',buf=>log(r,buf.toString().includes('429')?'RPC rate limited':'Worker warning, checking progress'))
 worker.on('error',()=>log(r,'worker error'))
 worker.on('exit',code=>{
  clearInterval(watchdog); children.delete(r.id)
  if(stopping||!active(r))return
  if(code===0){update(r,'finished');return}
  update(r,'retrying')
  setTimeout(()=>launch(r),10000)
 })
}
function clean(){
 const now=Date.now()
 for(const r of data.rooms){
  if(active(r)&&!r.started&&now-(r.opened||r.created)>(r.opened?ttl:1800000)){
   update(r,'expired');children.get(r.id)?.kill()
  }
 }
 data.rooms=data.rooms.filter(r=>active(r)||now-r.changed<86400000)
 data.created=data.created.filter(t=>now-t<86400000)
 save()
}
function validate({wallet,mode,at,nonce,signature,rounds,difficulty}){
 const custom=rounds!==undefined||difficulty!==undefined
 if(custom&&(![3,5,10].includes(rounds)||![0,1,2].includes(difficulty)))return false
 if(!['solo','invite'].includes(mode)||!Number.isSafeInteger(at)||Math.abs(Date.now()-at)>120000||!/^[a-f0-9-]{36}$/.test(nonce))return false
 if([wallet,mode,nonce,signature].some(v=>typeof v!=='string'))return false
 const key=new PublicKey(wallet)
 if(key.toBase58()!==wallet)return false
 const bytes=Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),key.toBuffer()])
 const text=['TARRRIF devnet room',mode,wallet,at,nonce,...(custom?[rounds,difficulty]:[])].join('\n')
 return verify(null,Buffer.from(text),{key:bytes,type:'spki',format:'der'},bs58.decode(signature))
}
const view=({id,state,mode,wallet,created,rounds=3,difficulty=1})=>({id,state,mode,creator:wallet,created,rounds,difficulty})
function create(body,reply){
 if(!body||!['at,mode,nonce,signature,wallet','at,difficulty,mode,nonce,rounds,signature,wallet'].includes(Object.keys(body).sort().join(',')))return reply(400,{error:'Expected only a signed room request.'})
 if(!validate(body))return reply(401,{error:'Expired or invalid wallet signature. Check the clock and retry.'})
 const {wallet,mode,nonce,rounds=3,difficulty=1}=body
 const prev=data.rooms.find(r=>r.wallet===wallet&&(r.nonce===nonce||active(r)))
 if(prev)return reply(prev.nonce===nonce?200:409,{...view(prev),error:'You already have a room. Resume it first.'})
 if(count()>=cap)return reply(429,{error:'All rooms are busy. Try again after a match ends.'})
 if(data.created.filter(t=>Date.now()-t<60000).length>=cap)return reply(429,{error:'Creation limit reached. Retry in a minute.'})
 if(data.created.length>=limit)return reply(429,{error:'Daily devnet lobby limit reached. Try again later.'})
 const key=Keypair.generate(), id=key.publicKey.toBase58(), name='match-'+randomUUID()
 const r={id,mode,rounds,difficulty,wallet,nonce,state:'creating',created:Date.now(),changed:Date.now()}
 writeFileSync('target/deploy/'+name+'-keypair.json',JSON.stringify([...key.secretKey]),{flag:'wx',mode:0o600})
 store(directory+'/'+id+'.json',{name,rounds,difficulty,trade,results,min:mode==='solo'?1:2,wait:mode==='solo'?3:12,seed:Math.floor(Math.random()*24)})
 data.rooms.push(r);data.created.push(r.created);save();launch(r);reply(201,view(r))
}
clean()
data.rooms.filter(active).forEach(launch)
setInterval(clean,30000)
const server=createServer(async(req,res)=>{
 const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
 const origin=req.headers.origin
 if(origin){
  if(!origins.includes(origin))return reply(403,{error:'Origin not allowed'})
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Headers','content-type')
  res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
 }
 if(req.method==='OPTIONS')return reply(200,{})
 if(req.method==='GET'&&req.url==='/healthz')return reply(200,{ok:true,active:count(),workers:children.size,cap,retrying:data.rooms.filter(r=>r.state==='retrying').length})
 if(req.method==='GET'&&req.url.startsWith('/rooms/')){
  const r=data.rooms.find(r=>req.url==='/rooms/'+r.id)
  return r?reply(200,view(r)):reply(404,{error:'Unknown room. Check the link.'})
 }
 if(req.method!=='POST'||req.url!=='/rooms')return reply(404,{error:'Not found'})
 if(throttled(req))return reply(429,{error:'Too many room requests. Wait a minute and retry.'})
 try{
  let text=''
  for await(const chunk of req){text+=chunk;if(text.length>1600)return reply(413,{error:'Request too large'})}
  create(JSON.parse(text),reply)
 }catch{return reply(400,{error:'Room request failed. Check your signature and retry.'})}
})
server.requestTimeout=10000
server.listen(setting('PORT',8787,1,65535),env.BIND||'127.0.0.1',()=>console.log('Room keeper listening',server.address().port))
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{
 stopping=true;server.close()
 for(const child of children.values())child.kill()
 setTimeout(()=>process.exit(0),1200)
})
