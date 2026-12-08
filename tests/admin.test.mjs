import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { __setTestQuery } from '../lib/db.js';
import { sha256 } from '../lib/crypto.js';
import { adminSessionTag } from '../lib/global-admin.js';
import { FEATURE_DEFINITIONS, featureIsOn, channelAvailability, channelFlagKeys } from '../lib/features.js';
import { eligibility } from '../lib/pipeline.js';
import { GET, POST } from '../api/index.js';

process.env.NODE_ENV='test';
process.env.DATABASE_URL='postgresql://test:secret@mock.neon.tech/neondb';
process.env.ENCRYPTION_KEY='1'.repeat(64);
process.env.GLOBAL_ADMIN_PASSWORD='A-private-test-only-admin-passphrase-12345';

const adminId='00000000-0000-4000-8000-000000000001',memberId='00000000-0000-4000-8000-000000000002';
const users={
  [adminId]:{id:adminId,name:'Platform Owner',email:'ninadxbuilds@gmail.com',role:'admin',status:'active'},
  [memberId]:{id:memberId,name:'Member User',email:'member@example.com',role:'member',status:'active'}
};
const rawAdmin='a'.repeat(64),rawMember='b'.repeat(64),rawBridge='c'.repeat(64);
const sessions=new Map([[sha256(rawAdmin),adminId],[sha256(rawMember),memberId]]);
const flags=new Map(FEATURE_DEFINITIONS.map(d=>[d.key,true]));
const actions=[];const overrides=new Map();
function queryStub(sql,args=[]){
  const q=sql.replace(/\s+/g,' ').trim();
  if(q.startsWith('CREATE TABLE IF NOT EXISTS rp_meta'))return [];
  if(q.includes("SELECT value FROM rp_meta WHERE key='schema_version'"))return [{value:'12'}];
  if(q.includes('FROM rp_sessions s JOIN rp_users u')){const id=sessions.get(args[0]);return id?[{...users[id],admin_verified_at:id===adminId?new Date():null,admin_secret_tag:id===adminId?adminSessionTag():null}]:[];}
  if(q.startsWith('UPDATE rp_users SET last_seen_at'))return [];
  if(q.includes('FROM rp_preferences p JOIN rp_users u'))return args[0]===sha256(rawBridge)&&users[memberId].status==='active'?[{user_id:memberId}]:[];
  if(q.startsWith('SELECT enabled FROM rp_feature_flags WHERE key='))return [{enabled:flags.get(args[0])}];
  if(q.includes('FROM rp_feature_flags f LEFT JOIN rp_feature_overrides'))return [...flags.entries()].map(([key,enabled])=>({key,global_enabled:enabled,user_enabled:overrides.has(`${args[0]}:${key}`)?overrides.get(`${args[0]}:${key}`):null}));
  if(q.startsWith('SELECT key,enabled,updated_at FROM rp_feature_flags'))return [...flags.entries()].map(([key,enabled])=>({key,enabled,updated_at:new Date().toISOString()}));
  if(q.startsWith('SELECT enabled FROM rp_feature_flags WHERE key='))return [{enabled:flags.get(args[0])}];
  if(q.startsWith('UPDATE rp_feature_flags SET enabled=')){flags.set(args[0],args[1]);return [];}
  if(q.startsWith('INSERT INTO rp_admin_audit')){actions.push({actor:args[0],target:args[1],action:args[2],detail:args[3]});return [];}
  if(q.startsWith('SELECT id FROM rp_users WHERE id='))return users[args[0]]?[{id:args[0]}]:[];
  if(q.startsWith('SELECT id,status FROM rp_users WHERE id='))return users[args[0]]?[{id:args[0],status:users[args[0]].status}]:[];
  if(q.startsWith('SELECT role FROM rp_users WHERE id='))return users[args[0]]?[{role:users[args[0]].role}]:[];
  if(q.startsWith('UPDATE rp_users SET status=')){users[args[0]].status=args[1];return [];}
  if(q.startsWith('DELETE FROM rp_sessions WHERE user_id=')){for(const [token,id]of sessions)if(id===args[0])sessions.delete(token);return [];}
  if(q.startsWith('UPDATE rp_channels SET enabled=false'))return [];
  if(q.startsWith('DELETE FROM rp_feature_overrides')){overrides.delete(`${args[0]}:${args[1]}`);return [];}
  if(q.startsWith('INSERT INTO rp_feature_overrides')){overrides.set(`${args[0]}:${args[1]}`,args[2]);return [];}
  if(q.startsWith('SELECT id,name,email,role,status,created_at,last_login_at,last_seen_at FROM rp_users'))return users[args[0]]?[users[args[0]]]:[];
  if(q.startsWith('SELECT platform,mode,enabled,last_seen_at FROM rp_channels'))return [];
  if(q.includes('AS incoming')&&q.includes('FROM rp_messages'))return [{incoming:0,ai_sent:0,failed:0}];
  if(q.startsWith('SELECT flag_key,enabled FROM rp_feature_overrides'))return [...overrides.entries()].filter(([k])=>k.startsWith(args[0]+':')).map(([k,enabled])=>({flag_key:k.split(':')[1],enabled}));
  if(q.startsWith('SELECT event,severity,detail,created_at FROM rp_events'))return [];
  if(q.startsWith('SELECT * FROM rp_channels WHERE user_id='))return [{platform:args[1],mode:'companion',enabled:true}];
  return [];
}
__setTestQuery(queryStub);
function get(op,cookie){return GET(new Request(`https://replypilot.example/api?op=${op}`,{headers:cookie?{cookie:`rp_session=${cookie}`}:{}}));}
function post(op,body,cookie){return POST(new Request(`https://replypilot.example/api?op=${op}`,{method:'POST',headers:{cookie:`rp_session=${cookie}`,'content-type':'application/json',origin:'https://replypilot.example'},body:JSON.stringify(body)}));}

test('feature catalog contains WhatsApp/Instagram master switches and personal/official methods',()=>{
  for(const key of ['whatsapp','instagram','whatsapp_personal','whatsapp_official','instagram_personal','instagram_official','ai_auto_reply'])assert.ok(FEATURE_DEFINITIONS.some(f=>f.key===key),key);
  assert.deepEqual(channelFlagKeys('instagram','companion'),['instagram','instagram_personal']);
  assert.deepEqual(channelFlagKeys('whatsapp','official'),['whatsapp','whatsapp_official']);
});
test('effective feature rules are fail-closed, global OFF overrides per-user ON',()=>{
  assert.equal(featureIsOn({},'whatsapp'),false);
  const flagOn={whatsapp:{globalEnabled:true,userEnabled:true},whatsapp_personal:{globalEnabled:true,userEnabled:null}};
  assert.equal(channelAvailability(flagOn,'whatsapp','companion').ok,true);
  assert.equal(channelAvailability({...flagOn,whatsapp:{globalEnabled:false,userEnabled:true}},'whatsapp','companion').ok,false);
  assert.equal(channelAvailability({...flagOn,whatsapp_personal:{globalEnabled:true,userEnabled:false}},'whatsapp','companion').ok,false);
});
test('platform AI feature OFF blocks otherwise eligible auto-replies',()=>{
  const base={preferences:{auto_enabled:true,pilot_mode:false},cloudflareConfigured:true,thread:{allowed:true},channel:{platform:'instagram',mode:'companion',enabled:true}};
  const features={instagram:{globalEnabled:true,userEnabled:null},instagram_personal:{globalEnabled:true,userEnabled:null},ai_auto_reply:{globalEnabled:false,userEnabled:true}};
  assert.equal(eligibility({...base,features}).code,'admin_ai_off');
});
test('non-admin receives 403, anonymous receives 401; browser is not authorization',async()=>{
  assert.equal((await get('admin-flags')).status,401);
  assert.equal((await get('admin-flags',rawMember)).status,403);
  assert.equal((await post('admin-flag',{key:'whatsapp',enabled:false,reason:'Admin-only operation'},rawMember)).status,403);
});
test('administrator reads flags without receiving user access tokens or message contents',async()=>{
  const response=await get('admin-flags',rawAdmin);assert.equal(response.status,200);
  const raw=await response.text();const body=JSON.parse(raw);
  assert.equal(body.flags.length,FEATURE_DEFINITIONS.length);assert.ok(!raw.includes('token_cipher'));assert.ok(!raw.includes('body'));
});
test('global WhatsApp disable is audited and blocks a member enabling personal WhatsApp',async()=>{
  const response=await post('admin-flag',{key:'whatsapp',enabled:false,reason:'Maintenance period'},rawAdmin);
  assert.equal(response.status,200);assert.equal(flags.get('whatsapp'),false);
  assert.equal(actions.at(-1).action,'feature_flag_changed');
  const forbidden=await post('channel-save',{platform:'whatsapp',mode:'companion',enabled:true},rawMember);
  assert.equal(forbidden.status,403);assert.match((await forbidden.json()).error,/disabled/i);
  // Restoring the switch enables both methods, subject to their independent flags.
  const restored=await post('admin-flag',{key:'whatsapp',enabled:true,reason:'Maintenance complete'},rawAdmin);
  assert.equal(restored.status,200);assert.equal(flags.get('whatsapp'),true);
});
test('a method-specific admin flag blocks only that method and requires a change reason',async()=>{
  const noReason=await post('admin-flag',{key:'instagram_personal',enabled:false,reason:'bad'},rawAdmin);
  assert.equal(noReason.status,400);
  const ok=await post('admin-flag',{key:'instagram_personal',enabled:false,reason:'Temporary provider failures'},rawAdmin);
  assert.equal(ok.status,200);
  assert.equal((await post('channel-save',{platform:'instagram',mode:'companion',enabled:true},rawMember)).status,403);
  const map=new Map(FEATURE_DEFINITIONS.map(def=>[def.key,{globalEnabled:flags.get(def.key),userEnabled:null}]));
  assert.equal(channelAvailability(Object.fromEntries(map),'instagram','official').ok,true);
  await post('admin-flag',{key:'instagram_personal',enabled:true,reason:'Issue resolved'},rawAdmin);
});
test('user-specific override can disable personal WhatsApp without changing global flag',async()=>{
  const res=await post('admin-user-flag',{userId:memberId,key:'whatsapp_personal',enabled:false,reason:'Controlled pilot'},rawAdmin);
  assert.equal(res.status,200);assert.equal(overrides.get(`${memberId}:whatsapp_personal`),false);
  assert.equal((await post('channel-save',{platform:'whatsapp',mode:'companion',enabled:true},rawMember)).status,403);
  assert.equal((await post('admin-user-flag',{userId:memberId,key:'whatsapp_personal',enabled:null,reason:'Access restored'},rawAdmin)).status,200);
});
test('admin cannot suspend their own account, but can suspend member and revoke sessions',async()=>{
  assert.equal((await post('admin-user-status',{userId:adminId,status:'suspended',reason:'Accidental click'},rawAdmin)).status,403);
  const suspended=await post('admin-user-status',{userId:memberId,status:'suspended',reason:'Compliance review'},rawAdmin);
  assert.equal(suspended.status,200);assert.equal(users[memberId].status,'suspended');
  assert.equal((await get('bootstrap',rawMember)).status,401);
  assert.equal(actions.at(-1).action,'user_status_changed');
  const restored=await post('admin-user-status',{userId:memberId,status:'active',reason:'Review completed'},rawAdmin);
  assert.equal(restored.status,200);
  // Simulate a new sign-in after restoring the account (the prior cookie remains revoked).
  sessions.set(sha256(rawMember),memberId);
});
test('admin HTML is static but all admin data access requires authorized server APIs',async()=>{
  const root=fileURLToPath(new URL('../',import.meta.url));
  const html=await readFile(join(root,'public','admin.html'),'utf8');
  const app=await readFile(join(root,'public','admin.js'),'utf8');
  assert.match(html,/Feature flags/);assert.match(html,/Users & accounts/);assert.match(html,/Audit activity/);
  assert.match(app,/admin-flag/);assert.match(app,/admin-user-status/);assert.match(app,/admin-user-flag/);
  assert.doesNotMatch(html,/ADMIN_EMAIL|ENCRYPTION_KEY=/);
});

test('a disabled Personal Instagram flag blocks companion polling before leasing jobs',async()=>{
  await post('admin-flag',{key:'instagram_personal',enabled:false,reason:'Pause personal integration'},rawAdmin);
  const request=new Request('https://replypilot.example/api?op=bridge-poll&platform=instagram',{headers:{authorization:`Bearer ${rawBridge}`}});
  const response=await GET(request);
  assert.equal(response.status,403);
  assert.match((await response.json()).error,/disabled/i);
  await post('admin-flag',{key:'instagram_personal',enabled:true,reason:'Enable after investigation'},rawAdmin);
});
test('disabling manual replies blocks manual outgoing messages',async()=>{
  await post('admin-flag',{key:'manual_replies',enabled:false,reason:'Temporary maintenance'},rawAdmin);
  const response=await post('manual-reply',{threadId:'00000000-0000-4000-8000-0000000000bb',text:'Hi'},rawMember);
  assert.equal(response.status,403);
  assert.match((await response.json()).error,/disabled/i);
  await post('admin-flag',{key:'manual_replies',enabled:true,reason:'Maintenance complete'},rawAdmin);
});
test('suspended users cannot authenticate their companion even with correct bridge key',async()=>{
  users[memberId].status='suspended';
  const response=await GET(new Request('https://replypilot.example/api?op=bridge-poll&platform=instagram',{headers:{authorization:`Bearer ${rawBridge}`}}));
  assert.equal(response.status,401);
  users[memberId].status='active';
});
