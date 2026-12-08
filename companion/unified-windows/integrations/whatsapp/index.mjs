/* Optional unofficial companion. Netlify/cloud AI are NOT the WhatsApp Web host. */
import { mkdirSync,readFileSync,writeFileSync,existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import makeWASocket, {useMultiFileAuthState,DisconnectReason} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrTerminal from 'qrcode-terminal';
import qrcode from 'qrcode';

const helperDir = dirname(fileURLToPath(import.meta.url));
// Both channels read one shared configuration from the extracted ZIP root.
try {process.loadEnvFile?.(join(helperDir, '..', '..', '.env'));} catch {}
const apiUrl=(process.env.REPLYPILOT_API_URL||'').trim().replace(/\/$/,'');
const key=(process.env.REPLYPILOT_BRIDGE_KEY||'').trim();
if(!/^https:\/\/[a-z\d.-]+\/(api)(?:\?.*)?$/i.test(apiUrl) || !/^[0-9a-f]{64}$/i.test(key)){
  console.error('Set REPLYPILOT_API_URL=https://your-app.netlify.app/api and REPLYPILOT_BRIDGE_KEY in .env');process.exit(1);
}
const dir=join(helperDir,'auth');mkdirSync(dir,{recursive:true});
const sentFile=join(dir,'sent-jobs.json');
let sent={};try{sent=JSON.parse(readFileSync(sentFile,'utf8'));}catch{}
const seenFile=join(dir,'seen.json');let seen={};try{seen=JSON.parse(readFileSync(seenFile,'utf8'));}catch{}
let socket=null;let ready=false;let retryCount=0;
const pollDelay=Math.max(5,Math.min(60,Number(process.env.POLL_SECONDS||8)))*1000;
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
function remember(file,map,key,value){map[key]=value;if(Object.keys(map).length>4000){for(const id of Object.keys(map).slice(0,1000))delete map[id];}writeFileSync(file,JSON.stringify(map));}
async function cloud(op,method='GET',payload=null){const separator=apiUrl.includes('?')?'&':'?';const url=`${apiUrl}${separator}op=${op}${op==='bridge-poll'?'&platform=whatsapp':''}`;
  const response=await fetch(url,{method,headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(30000)});
  const data=await response.json().catch(()=>({}));if(!response.ok||!data.ok)throw new Error(`Cloud error: ${String(data.error||response.status).slice(0,180)}`);return data;}
async function publishLocal(status,extra={}) {
  const url=process.env.REPLYPILOT_LOCAL_STATUS_URL;
  const token=process.env.REPLYPILOT_LOCAL_STATUS_TOKEN;
  if (!url||!token)return;
  try {
    await fetch(url,{method:'POST',headers:{'x-replypilot-local-token':token,'content-type':'application/json'},
      body:JSON.stringify({platform:'whatsapp',status,...extra}),signal:AbortSignal.timeout(2500)});
  } catch(e) { console.warn('[LOCAL] Connection Manager update failed:',e.message); }
}
async function publishPairing(status, extra={}) {
  // The LOCAL UI always receives the live QR, even when Netlify or its feature flags are offline.
  await publishLocal(status,extra);
  try { await cloud('bridge-status','POST',{platform:'whatsapp',status,...extra}); await publishLocal(status,{cloudStatus:'ok'}); }
  catch(err) { await publishLocal(status,{cloudStatus:'error',cloudMessage:err.message}); console.warn('[PAIRING] Cloud status failed (enable Personal WhatsApp):',err.message); }
}
function unwrap(root){let msg=root;for(let i=0;i<4;i++){msg=msg?.ephemeralMessage?.message||msg?.viewOnceMessage?.message||msg?.viewOnceMessageV2?.message||msg;}
  return String(msg?.conversation||msg?.extendedTextMessage?.text||'').trim();}
async function acceptIncoming(record){const jid=record.key?.remoteJid||'';if(record.key?.fromMe||!record.message||!/@(s\.whatsapp\.net|lid)$/.test(jid))return;
  const msgId=String(record.key.id||'');if(!msgId||seen[msgId])return;const text=unwrap(record.message);if(!text)return;
  try{await cloud('bridge-in','POST',{platform:'whatsapp',senderId:jid,displayName:record.pushName||'WhatsApp contact',text:text.slice(0,3500),externalId:`${jid}:${msgId}`});remember(seenFile,seen,msgId,1);console.log('[IN] Message synced with cloud from',record.pushName||jid);}catch(e){console.warn('[IN] Cloud sync failed:',e.message);}
}
async function connect(){
  console.log('Connecting WhatsApp Web (unofficial). Use a secondary account for testing.');
  void publishPairing('connecting');
  const {state,saveCreds}=await useMultiFileAuthState(dir);
  const sock=makeWASocket({auth:state,logger:pino({level:'silent'}),syncFullHistory:false,markOnlineOnConnect:false,printQRInTerminal:false});socket=sock;
  sock.ev.on('creds.update',saveCreds);
  sock.ev.on('messages.upsert',async e=>{if(e.type!=='notify')return;for(const record of e.messages||[])await acceptIncoming(record);});
  sock.ev.on('connection.update',async update=>{
    if(update.qr){
      console.log('\nOpen the LOCAL Connection Manager to scan this QR (WhatsApp > Linked Devices). Terminal fallback:\n');
      qrTerminal.generate(update.qr,{small:true});
      try { await publishPairing('scan_qr',{qrDataUrl:await qrcode.toDataURL(update.qr,{margin:2,scale:5})}); }
      catch(err){console.warn('QR rendering failed:',err.message);}
    }
    if(update.connection==='open'){
      ready=true;retryCount=0;
      void publishPairing('connected',{account:'WhatsApp linked'});
      console.log('WhatsApp linked. The web dashboard now shows Connected.');
    }
    if(update.connection==='close'){
      ready=false;
      const code=update.lastDisconnect?.error?.output?.statusCode;
      if(code===DisconnectReason.loggedOut){
        void publishPairing('logged_out');console.error('WhatsApp logged out. Remove only your auth session folder and restart to re-pair.');return;
      }
      void publishPairing('disconnected');
      const delay=Math.min(60000,2000*Math.pow(2,Math.min(++retryCount,5)));
      console.log('Disconnected. Reconnecting...');setTimeout(connect,delay);
    }
  });
}
async function poll(){
  if(!ready||!socket)return;
  try{const res=await cloud('bridge-poll');for(const job of res.jobs||[]){
    try{
      let remoteId=sent[job.id];
      if(!remoteId){const reply=await socket.sendMessage(job.sender_id,{text:job.body});remoteId=reply?.key?.id||'sent';remember(sentFile,sent,job.id,remoteId);}
      await cloud('bridge-ack','POST',{platform:'whatsapp',jobId:job.id,success:true,externalId:remoteId});
      console.log('[OUT] Reply delivered to WhatsApp');
    }catch(err){console.warn('[OUT] Send/ack failed:',err.message);if(!sent[job.id]){
      try{await cloud('bridge-ack','POST',{platform:'whatsapp',jobId:job.id,success:false,error:err.message});}catch{} }
    }
  }}catch(err){console.warn('Companion check:',err.message);}
}
await connect();
setInterval(poll,pollDelay);
setInterval(()=>{if(ready)void publishPairing('connected',{account:'WhatsApp linked'});},30000);
