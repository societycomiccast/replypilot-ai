/**
 * One-time secure owner bootstrap, run locally by the deployer with DATABASE_URL.
 * Never grants admin based only on an unverified email in a public signup form.
 * Usage: node scripts/create-admin.mjs owner@example.com
 */
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { stdin as input, stdout as output } from 'node:process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
try{process.loadEnvFile(join(root,'.env'));}catch{}
const { ensureSchema, query, databaseConfigured }=await import('../lib/db.js');
const { hashPassword }=await import('../lib/crypto.js');

const email=String(process.argv[2]||'').trim().toLowerCase();
if(!/^[^\s@]{1,60}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)){
  console.error('Usage: node scripts/create-admin.mjs owner@example.com');process.exit(1);
}
if(!databaseConfigured()) {console.error('DATABASE_URL is missing. Configure the same Neon database used by Netlify.');process.exit(1);}

async function hiddenPassword(){
  if(process.env.REPLYPILOT_BOOTSTRAP_PASSWORD)return process.env.REPLYPILOT_BOOTSTRAP_PASSWORD;
  if(!input.isTTY){throw new Error('This setup requires an interactive terminal for password entry.');}
  output.write('New administrator password (12+ characters; not echoed): ');
  return new Promise((resolvePromise,reject)=>{
    let password='';
    const cleanup=()=>{input.off('data',onData);input.setRawMode(false);input.pause();output.write('\n');};
    const onData=(chunk)=>{
      const data=chunk.toString('utf8');
      for(const char of data){
        if(char==='\r'||char==='\n'){cleanup();resolvePromise(password);return;}
        if(char==='\u0003'){cleanup();reject(new Error('Cancelled.'));return;}
        if(char==='\u007f'||char==='\b'){password=password.slice(0,-1);continue;}
        if(char>=' '&&password.length<200)password+=char;
      }
    };
    input.resume();input.setEncoding('utf8');input.setRawMode(true);input.on('data',onData);
  });
}
try{
  const password=await hiddenPassword();
  if(password.length<12||password.length>200)throw new Error('Password must be 12-200 characters.');
  await ensureSchema();
  const existing=await query('SELECT id FROM rp_users WHERE email=$1',[email]);
  if(existing.length)throw new Error('This address already has an account. For safety, this script never upgrades an existing, unverified registration. Use a new admin email.');
  const rows=await query(`INSERT INTO rp_users(name,email,password_hash,role,status) VALUES ($1,$2,$3,'admin','active')
    ON CONFLICT(email) DO NOTHING RETURNING id`,['Platform Administrator',email,hashPassword(password)]);
  if(!rows.length)throw new Error('That email was claimed by another account. Try a different admin email.');
  await query('INSERT INTO rp_preferences(user_id) VALUES ($1)',[rows[0].id]);
  console.log('Administrator created. Sign in at your Netlify site, then open /admin.html.');
  console.log('Email: '+email);
} catch(error){console.error('Admin setup failed:',error.message);process.exitCode=1;}
