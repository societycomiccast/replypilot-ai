import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyPairingUpdate,verifyEncryptedLogin,pairingView} from '../lib/pairing.js';
import {encrypt,sha256} from '../lib/crypto.js';
import {__setTestQuery} from '../lib/db.js';
import {GET,POST} from '../api/index.js';

process.env.NODE_ENV='test';
process.env.DATABASE_URL='postgresql://mock:mock@example.test/db';
process.env.ENCRYPTION_KEY='2'.repeat(64);
const userId='00000000-0000-4000-8000-000000000222';
const cookie='a'.repeat(64),bridge='b'.repeat(64);
let pairing=new Map(),request=null;
const now=()=>new Date().toISOString();
function stub(sql,args=[]){
 const q=sql.replace(/\s+/g,' ').trim();
 if(q.includes('SELECT value FROM rp_meta'))return [{value:'17'}];
 if(q.includes('FROM rp_sessions s JOIN rp_users u'))return args[0]===sha256(cookie)?[{id:userId,email:'sample@example.test',name:'Test User',role:'member',status:'active'}]:[];
 if(q.includes('FROM rp_preferences p JOIN rp_users u'))return args[0]===sha256(bridge)?[{user_id:userId}]:[];
 if(q.includes('FROM rp_feature_flags f LEFT JOIN rp_feature_overrides'))return ['whatsapp','whatsapp_personal','instagram','instagram_personal','ai_auto_reply','manual_replies'].map(key=>({key,global_enabled:true,user_enabled:null}));
 if(q.startsWith('SELECT * FROM rp_channels WHERE'))return [{id:'abc',user_id:userId,platform:args[1],mode:'companion',enabled:true}];
 if(q.startsWith('INSERT INTO rp_companion_pairing')){pairing.set(args[1],{status:args[2],qr_cipher:args[3],public_key:args[4],account:args[5],error:args[6],updated_at:now(),expires_at:args[3]?new Date(Date.now()+75e3).toISOString():null});return []}
 if(q.startsWith('SELECT status,qr_cipher,public_key,account,error,expires_at,updated_at FROM rp_companion_pairing')){return pairing.has(args[1])?[pairing.get(args[1])]:[];}
 if(q.startsWith('SELECT status,updated_at,public_key FROM rp_companion_pairing')){const p=pairing.get('instagram');return p?[p]:[]}
 if(q.startsWith('SELECT COUNT(*)::int AS count FROM rp_companion_auth_requests'))return [{count:0}];
 if(q.startsWith('INSERT INTO rp_companion_auth_requests')){request=JSON.parse(args[1]);return []}
 if(q.startsWith('WITH request AS (')){const value=request;request=null;return value?[{encrypted_command:value}]:[]}
 return [];
}
__setTestQuery(stub);
const get=(op,params='')=>GET(new Request('https://replypilot.example/api?op='+op+params,{headers:{cookie:`rp_session=${cookie}`}}));
const companion=(op,body,valid=true)=>POST(new Request('https://replypilot.example/api?op='+op,{method:'POST',headers:{authorization:`Bearer ${valid?bridge:'c'.repeat(64)}`,'content-type':'application/json'},body:JSON.stringify(body)}));
const post=(op,body)=>POST(new Request('https://replypilot.example/api?op='+op,{method:'POST',headers:{cookie:`rp_session=${cookie}`,origin:'https://replypilot.example','content-type':'application/json'},body:JSON.stringify(body)}));

test('WhatsApp QR accepts only finite PNG data URL and valid channel',()=>{
 const valid='data:image/png;base64,'+'a'.repeat(400);
 assert.equal(verifyPairingUpdate({platform:'whatsapp',status:'scan_qr',qrDataUrl:valid}).qr,valid);
 assert.throws(()=>verifyPairingUpdate({platform:'instagram',status:'scan_qr',qrDataUrl:valid}),/Invalid/);
 assert.throws(()=>verifyPairingUpdate({platform:'whatsapp',status:'scan_qr',qrDataUrl:'https://evil.example'}),/Invalid/);
 assert.throws(()=>verifyPairingUpdate({platform:'whatsapp',status:'connected',qrDataUrl:valid}),/Invalid/);
});
test('Instagram encrypted command rejects plaintext and malformed envelopes',()=>{
 assert.throws(()=>verifyEncryptedLogin({username:'person',password:'secret'}),/encrypted/i);
 assert.throws(()=>verifyEncryptedLogin({wrappedKey:'abc',iv:'abc',ciphertext:'abc'}),/Invalid encrypted/);
 const value={wrappedKey:'x'.repeat(342),iv:'y'.repeat(16),ciphertext:'z'.repeat(90)};
 assert.deepEqual(verifyEncryptedLogin(value),value);
});
test('pairing status expires, QR is not released after TTL',()=>{
 const fresh={status:'scan_qr',qr_cipher:encrypt('test'),updated_at:now(),expires_at:new Date(Date.now()-1000).toISOString()};
 assert.equal(pairingView(fresh).hasQr,undefined);
 assert.equal(pairingView({...fresh,updated_at:new Date(Date.now()-400000).toISOString()}).status,'offline');
 assert.equal(pairingView({...fresh,expires_at:new Date(Date.now()+30000).toISOString()}).hasQr,true);
});
test('companion cannot publish QR without correct key; user sees encrypted-at-rest QR only when signed in',async()=>{
 const fakeQr='data:image/png;base64,'+'a'.repeat(400);
 const invalid=await companion('bridge-status',{platform:'whatsapp',status:'scan_qr',qrDataUrl:fakeQr},false);
 assert.equal(invalid.status,401);
 const ok=await companion('bridge-status',{platform:'whatsapp',status:'scan_qr',qrDataUrl:fakeQr});
 assert.equal(ok.status,200);
 assert.ok(pairing.get('whatsapp').qr_cipher.startsWith('v1.'));
 assert.ok(!pairing.get('whatsapp').qr_cipher.includes('data:image'));
 const authenticated=await get('companion-status','&platform=whatsapp');
 assert.equal(authenticated.status,200);
 assert.equal((await authenticated.json()).pairing.qrDataUrl,fakeQr);
 const anonymous=await GET(new Request('https://replypilot.example/api?op=companion-status&platform=whatsapp'));
 assert.equal(anonymous.status,401);
});
test('encrypted Instagram login is queued but no raw credentials enter the cloud',async()=>{
 const keyPem='-----BEGIN PUBLIC KEY-----\n'+'a'.repeat(100)+'\n-----END PUBLIC KEY-----\n';
 const status=await companion('bridge-status',{platform:'instagram',status:'login_required',publicKey:keyPem});
 assert.equal(status.status,200);
 const empty=await post('companion-ig-login',{encrypted:{username:'my-account',password:'secret'}});
 assert.equal(empty.status,400);
 const encrypted={wrappedKey:'x'.repeat(342),iv:'y'.repeat(16),ciphertext:'z'.repeat(90)};
 const queued=await post('companion-ig-login',{encrypted});
 assert.equal(queued.status,200);
 const next=await GET(new Request('https://replypilot.example/api?op=bridge-auth-next&platform=instagram',{headers:{authorization:`Bearer ${bridge}`}}));
 assert.deepEqual((await next.json()).command,encrypted);
 const nextAgain=await GET(new Request('https://replypilot.example/api?op=bridge-auth-next&platform=instagram',{headers:{authorization:`Bearer ${bridge}`}}));
 assert.equal((await nextAgain.json()).command,null);
});
test('website offers WhatsApp scanner and Instagram sign-in but still one helper ZIP',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 for(const id of ['wa-pairing-panel','wa-pair-qr','ig-login-panel','ig-browser-login','ig-login-password'])assert.ok(html.includes(`id="${id}"`),id);
 assert.match(app,/companion-status/);
 assert.match(app,/crypto\.subtle\.encrypt/);
 assert.match(app,/companion-ig-login/);
 assert.equal((html.match(/href="\/downloads\/[^"]+\.zip"/g)||[]).length,1);
});
