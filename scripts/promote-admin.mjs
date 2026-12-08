/**
 * Promote an EXISTING account only after proving knowledge of its password
 * AND having operator access to the production Neon DATABASE_URL.
 * Usage: node scripts/promote-admin.mjs owner@example.com
 */
import { resolve,dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stdin as input,stdout as output } from 'node:process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
try{process.loadEnvFile(join(root,'.env'));}catch{}
const { ensureSchema,query,databaseConfigured }=await import('../lib/db.js');
const { checkPassword }=await import('../lib/crypto.js');
const email=String(process.argv[2]||'').trim().toLowerCase();
if(!/^[^\s@]{1,60}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)){
  console.error('Usage: node scripts/promote-admin.mjs owner@example.com');process.exit(1);
}
if(!databaseConfigured()) {console.error('DATABASE_URL is missing. Configure the operator connection to Neon.');process.exit(1);}
async function askSecret(){
  if(process.env.REPLYPILOT_BOOTSTRAP_PASSWORD)return process.env.REPLYPILOT_BOOTSTRAP_PASSWORD;
  if(!input.isTTY)throw new Error('Use an interactive terminal to enter the existing account password.');
  output.write('Existing account password (not echoed): ');
  return new Promise((accept,reject)=>{
    let pass='';
    const cleanup=()=>{input.off('data',onData);input.setRawMode(false);input.pause();output.write('\n');};
    const onData=buffer=>{for(const char of buffer.toString('utf8')){
      if(char==='\r'||char==='\n'){cleanup();accept(pass);return;}
      if(char==='\u0003'){cleanup();reject(new Error('Cancelled'));return;}
      if(char==='\b'||char==='\u007f'){pass=pass.slice(0,-1);continue;}
      if(char>=' '&&pass.length<200)pass+=char;
    }};
    input.resume();input.setEncoding('utf8');input.setRawMode(true);input.on('data',onData);
  });
}
try{
  const password=await askSecret();await ensureSchema();
  const rows=await query('SELECT id,password_hash,status,role FROM rp_users WHERE email=$1',[email]);
  if(!rows[0] || !checkPassword(password,rows[0].password_hash))throw new Error('Existing account or password is incorrect. No role was changed.');
  if(rows[0].status!=='active')throw new Error('Account must be active before it can be promoted.');
  if(rows[0].role==='admin') {console.log('This account is already an administrator.');process.exit(0);}
  await query(`UPDATE rp_users SET role='admin',updated_at=now() WHERE id=$1 AND status='active'`,[rows[0].id]);
  await query(`INSERT INTO rp_admin_audit(actor_user_id,target_user_id,action,detail)
    VALUES ($1,$1,'admin_bootstrap','Existing account password verified by operator-side bootstrap script')`,[rows[0].id]);
  console.log('Administrator role granted to '+email+'. Sign out and back in, then open /admin.html.');
}catch(error){console.error('Promotion failed:',error.message);process.exitCode=1;}
