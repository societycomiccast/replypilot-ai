import { query } from './db.js';
import { randomSecret, sha256, hashPassword, checkPassword, constantTimeEqual } from './crypto.js';
import { GLOBAL_ADMIN_EMAIL, adminSessionTag } from './global-admin.js';

const cookieName='rp_session';
function readCookie(req,name) {
  const value=req.headers.get('cookie')||'';
  for(const item of value.split(';')) {
    const [key,...rest]=item.trim().split('=');
    if(key===name) return rest.join('=');
  }
  return '';
}
export async function currentUser(req) {
  const secret=readCookie(req,cookieName);
  if (!/^[a-f0-9]{64}$/i.test(secret)) return null;
  const records=await query(`SELECT u.id,u.email,u.name,u.role,u.status,s.admin_verified_at,s.admin_secret_tag
    FROM rp_sessions s JOIN rp_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()`,[sha256(secret)]);
  if(!records[0]) return null;
  const user=records[0];
  // A normal ReplyPilot sign-in is never sufficient to access the global admin console.
  const currentTag=adminSessionTag();
  const elevated=Boolean(user.admin_verified_at && user.admin_secret_tag && currentTag && constantTimeEqual(user.admin_secret_tag,currentTag));
  return {id:user.id,email:user.email,name:user.name,role:user.role,status:user.status,admin_verified:elevated};
}
export async function signup({name,email,password}) {
  email=String(email||'').trim().toLowerCase(); name=String(name||'').trim();
  if (!/^[^\s@]{1,60}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) throw Object.assign(new Error('Enter a valid email address.'),{status:400});
  if(email===GLOBAL_ADMIN_EMAIL) throw Object.assign(new Error('This address is reserved for the Global Admin. Please use the dedicated Admin Portal.'),{status:403});
  if(name.length<2||name.length>70) throw Object.assign(new Error('Enter your name (2–70 characters).'),{status:400});
  if(typeof password!=='string'||password.length<12||password.length>200) throw Object.assign(new Error('Password must have 12–200 characters.'),{status:400});
  const hashed=hashPassword(password);
  const results=await query('INSERT INTO rp_users(name,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING id,name,email,role,status',[name,email,hashed]);
  const user=results[0];
  if(!user) throw Object.assign(new Error('This email is already registered.'),{status:409});
  await query('INSERT INTO rp_preferences(user_id) VALUES ($1)',[user.id]);
  return user;
}
export async function login(email,password) {
  const normalized=String(email||'').trim().toLowerCase();
  if (!normalized || typeof password!=='string') throw Object.assign(new Error('Incorrect email or password.'),{status:401});
  const attempts=await query(`SELECT attempts FROM rp_login_attempts WHERE email=$1 AND window_start>now()-interval '15 minutes'`,[normalized]);
  if(attempts[0]?.attempts>=10) throw Object.assign(new Error('Too many login attempts. Try again in 15 minutes.'),{status:429});
  const rows=await query('SELECT id,name,email,role,status,password_hash FROM rp_users WHERE email=$1',[normalized]);
  if(!rows[0] || !checkPassword(password,rows[0].password_hash)) {
    await query(`INSERT INTO rp_login_attempts(email,attempts,window_start) VALUES ($1,1,now())
      ON CONFLICT (email) DO UPDATE SET attempts=CASE WHEN rp_login_attempts.window_start>now()-interval '15 minutes' THEN rp_login_attempts.attempts+1 ELSE 1 END,window_start=CASE WHEN rp_login_attempts.window_start>now()-interval '15 minutes' THEN rp_login_attempts.window_start ELSE now() END`,[normalized]);
    throw Object.assign(new Error('Incorrect email or password.'),{status:401});
  }
  if(rows[0].status!=='active') throw Object.assign(new Error('This account is suspended. Contact the platform administrator.'),{status:403});
  await query('DELETE FROM rp_login_attempts WHERE email=$1',[normalized]);
  await query('UPDATE rp_users SET last_login_at=now(),last_seen_at=now() WHERE id=$1',[rows[0].id]);
  return rows[0];
}
export async function newSession(userId,{adminVerified=false}={}) {
  const raw=randomSecret();
  if(adminVerified) {
    const tag=adminSessionTag();
    if(!tag) throw new Error('Global Admin session secret is not configured.');
    await query(`INSERT INTO rp_sessions(token_hash,user_id,expires_at,admin_verified_at,admin_secret_tag)
      VALUES ($1,$2,now()+interval '7 days',now(),$3)`,[sha256(raw),userId,tag]);
  }else {
    await query(`INSERT INTO rp_sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '7 days')`,[sha256(raw),userId]);
  }
  return raw;
}
export async function logout(req) {
  const raw=readCookie(req,cookieName);
  if(raw) await query('DELETE FROM rp_sessions WHERE token_hash=$1',[sha256(raw)]);
}
export function sessionCookie(req,raw,deleteCookie=false) {
  const secure=new URL(req.url).protocol==='https:';
  return `${cookieName}=${deleteCookie?'':raw}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${deleteCookie?0:604800}${secure?'; Secure':''}`;
}
export function verifyRequestOrigin(req) {
  const origin=req.headers.get('origin');
  if(origin && new URL(origin).origin!==new URL(req.url).origin) throw Object.assign(new Error('Origin check failed.'),{status:403});
}
