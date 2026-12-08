import test from 'node:test';
import assert from 'node:assert/strict';
import { __setTestQuery } from '../lib/db.js';
import { sha256, hashPassword } from '../lib/crypto.js';
import { GLOBAL_ADMIN_EMAIL, adminSessionTag } from '../lib/global-admin.js';
import { signup } from '../lib/auth.js';
import { GET, POST } from '../api/index.js';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:secret@mock.neon.tech/neondb';
process.env.ENCRYPTION_KEY = '8'.repeat(64);
const PASSWORD='a-very-long-strong-admin-secret-only-for-tests-9987';
process.env.GLOBAL_ADMIN_PASSWORD=PASSWORD;
const base='https://replypilot.example';
const userId='00000000-0000-4000-8000-000000000099';
const memberId='00000000-0000-4000-8000-000000000088';
let users=new Map();
let sessions=new Map();
let failedAttempts=0;
let adminAudit=[];
let flags = new Map([['whatsapp',true],['instagram',true]]);
const compact=x=>x.replace(/\s+/g,' ').trim();
function stub(sql, args=[]) {
  const q=compact(sql);
  if(q.startsWith('CREATE TABLE IF NOT EXISTS rp_meta'))return [];
  if(q.includes("SELECT value FROM rp_meta WHERE key='schema_version'"))return [{value:'19'}];
  if(q.startsWith('SELECT attempts FROM rp_login_attempts'))return failedAttempts?[{attempts:failedAttempts}]:[];
  if(q.startsWith('INSERT INTO rp_login_attempts')){failedAttempts++;return [];}
  if(q.startsWith('DELETE FROM rp_login_attempts')){failedAttempts=0;return [];}
  if(q.startsWith('INSERT INTO rp_users(name,email,password_hash,role,status,last_login_at,last_seen_at)')){
    const old=users.get(args[0]);const u={id:old?.id||userId,name:old?.name||'Global Administrator',email:args[0],password_hash:args[1],role:'admin',status:'active'};
    users.set(args[0],u);return [u];
  }
  if(q.startsWith('INSERT INTO rp_preferences'))return [];
  if(q.startsWith('DELETE FROM rp_sessions WHERE user_id=')){
    for(const [token,record] of sessions)if(record.userId===args[0])sessions.delete(token);
    return [];
  }
  if(q.startsWith('INSERT INTO rp_admin_audit')){adminAudit.push(q);return [];}
  if(q.startsWith('INSERT INTO rp_sessions(')){
    sessions.set(args[0],{userId:args[1],adminVerifiedAt:q.includes('admin_verified_at')?new Date().toISOString():null,adminTag:args[2]||null});return [];
  }
  if(q.includes('FROM rp_sessions s JOIN rp_users u')){
    const s=sessions.get(args[0]);const u=s&&[...users.values()].find(x=>x.id===s.userId);
    return u?[{...u,admin_verified_at:s.adminVerifiedAt,admin_secret_tag:s.adminTag}]:[];
  }
  if(q.startsWith('SELECT id,name,email,role,status,password_hash FROM rp_users WHERE email=')){
    const u=users.get(args[0]);return u?[u]:[];
  }
  if(q.startsWith('UPDATE rp_users SET last_login_at='))return [];
  if(q.startsWith('SELECT key,enabled,updated_at FROM rp_feature_flags'))return [...flags].map(([key,enabled])=>({key,enabled,updated_at:new Date().toISOString()}));
  if(q.startsWith('SELECT enabled FROM rp_feature_flags WHERE key='))return [{enabled:flags.get(args[0])}];
  if(q.startsWith('UPDATE rp_feature_flags SET enabled=')){flags.set(args[0],args[1]);return [];}
  if(q.startsWith('INSERT INTO rp_admin_audit(')){adminAudit.push(q);return [];}
  if(q.startsWith('DELETE FROM rp_sessions WHERE token_hash=')){sessions.delete(args[0]);return [];}
  throw new Error('Unhandled mock query: '+q.slice(0,160));
}
__setTestQuery(stub);
function reset(){users=new Map();sessions=new Map();failedAttempts=0;adminAudit=[];flags=new Map([['whatsapp',true],['instagram',true]]);process.env.GLOBAL_ADMIN_PASSWORD=PASSWORD;}
function post(op,body,cookie=''){
  return POST(new Request(base+'/api?op='+op,{method:'POST',headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)}));
}
function get(op,cookie=''){
  return GET(new Request(base+'/api?op='+op,{headers:cookie?{cookie}:{}}));
}
const cookieOf=r=>(r.headers.get('set-cookie')||'').split(';')[0];

test('global admin is fixed to one e-mail and password is configured only on server',async()=>{
  reset();
  let r=await get('admin-config');
  let data=await r.json();assert.equal(data.adminEmail,GLOBAL_ADMIN_EMAIL);assert.equal(data.passwordConfigured,true);
  delete process.env.GLOBAL_ADMIN_PASSWORD;
  r=await post('admin-login',{email:GLOBAL_ADMIN_EMAIL,password:PASSWORD});
  assert.equal(r.status,503);assert.equal(users.size,0);
  process.env.GLOBAL_ADMIN_PASSWORD=PASSWORD;
});

test('wrong email or wrong secret is denied; no account is promoted',async()=>{
  reset();
  let r=await post('admin-login',{email:'other@example.com',password:PASSWORD});
  assert.equal(r.status,401);assert.equal(r.headers.get('set-cookie'),null);
  r=await post('admin-login',{email:GLOBAL_ADMIN_EMAIL,password:'wrong-password-123456'});
  assert.equal(r.status,401);assert.equal(users.size,0);assert.equal(failedAttempts,2);
});

test('successful Global Admin sign-in creates dedicated elevated session without CLI scripts',async()=>{
  reset();
  const r=await post('admin-login',{email:'NinadxBuilds@Gmail.com',password:PASSWORD});
  assert.equal(r.status,200);const cookie=cookieOf(r);
  assert.match(cookie,/^rp_session=[a-f0-9]{64}$/);
  const saved=users.get(GLOBAL_ADMIN_EMAIL);assert.ok(saved);assert.equal(saved.role,'admin');
  assert.ok(!JSON.stringify(saved).includes(PASSWORD));assert.equal(failedAttempts,0);
  assert.ok(adminAudit.length>=1);
  const response=await get('admin-flags',cookie);
  assert.equal(response.status,200);const body=await response.json();assert.equal(body.ok,true);
});

test('regular user session cannot access admin endpoints even with pinned email and DB admin role',async()=>{
  reset();
  const r=await post('admin-login',{email:GLOBAL_ADMIN_EMAIL,password:PASSWORD});
  const adminCookie=cookieOf(r);
  const normal=await post('login',{email:GLOBAL_ADMIN_EMAIL,password:PASSWORD});
  assert.equal(normal.status,200);
  const normalCookie=cookieOf(normal);
  assert.notEqual(normalCookie,adminCookie);
  assert.equal((await get('admin-flags',normalCookie)).status,403);
  assert.equal((await get('admin-flags',adminCookie)).status,200);
});

test('other account with role admin and injected elevated tag is denied by pinned email',async()=>{
  reset();
  users.set('other@example.com',{id:memberId,name:'Other',email:'other@example.com',role:'admin',status:'active',password_hash:hashPassword('some random user password')});
  const token=sha256('f'.repeat(64));
  sessions.set(token,{userId:memberId,adminVerifiedAt:new Date().toISOString(),adminTag:adminSessionTag()});
  const r=await get('admin-flags','rp_session='+'f'.repeat(64));
  assert.equal(r.status,403);
});

test('rotating admin password immediately invalidates earlier elevated sessions',async()=>{
  reset();
  const signed=await post('admin-login',{email:GLOBAL_ADMIN_EMAIL,password:PASSWORD});
  const cookie=cookieOf(signed);
  assert.equal((await get('admin-flags',cookie)).status,200);
  process.env.GLOBAL_ADMIN_PASSWORD='A-different-long-strong-new-admin-password-1122';
  assert.equal((await get('admin-flags',cookie)).status,403);
  const newLogin=await post('admin-login',{email:GLOBAL_ADMIN_EMAIL,password:process.env.GLOBAL_ADMIN_PASSWORD});
  assert.equal(newLogin.status,200);
  assert.equal((await get('admin-flags',cookieOf(newLogin))).status,200);
});

test('global administrator can reclaim an existing regular account after server-secret verification',async()=>{
  reset();
  users.set(GLOBAL_ADMIN_EMAIL,{id:userId,email:GLOBAL_ADMIN_EMAIL,name:'Previously Registered User',role:'member',status:'active',password_hash:hashPassword('old-existing-password-long')});
  const existingCookie='rp_session='+'e'.repeat(64);
  sessions.set(sha256('e'.repeat(64)),{userId,adminVerifiedAt:null,adminTag:null});
  assert.equal((await get('admin-flags',existingCookie)).status,403);
  const signed=await post('admin-login',{email:GLOBAL_ADMIN_EMAIL,password:PASSWORD});
  assert.equal(signed.status,200);assert.equal(users.get(GLOBAL_ADMIN_EMAIL).role,'admin');
  assert.equal((await get('admin-flags',existingCookie)).status,401);
  assert.equal((await get('admin-flags',cookieOf(signed))).status,200);
});

test('admin login rate limits incorrect passwords',async()=>{
  reset();
  for(let i=0;i<8;i++)assert.equal((await post('admin-login',{email:GLOBAL_ADMIN_EMAIL,password:'this-is-a-wrong-password'})).status,401);
  assert.equal((await post('admin-login',{email:GLOBAL_ADMIN_EMAIL,password:PASSWORD})).status,429);
});

test('public registration refuses the reserved Global Admin e-mail',async()=>{
  reset();
  await assert.rejects(signup({name:'Try Owner',email:'NinadxBuilds@Gmail.com',password:PASSWORD}),e=>e.status===403);
});
