/* Vercel Cron: runs the previous completed local date per opted-in workspace. */
import { timingSafeEqual } from 'node:crypto';
import { databaseConfigured, ensureSchema } from '../lib/db.js';
import { runDailyCron } from '../lib/insights.js';
const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
export async function GET(request){
  const secret=process.env.CRON_SECRET||'';
  const given=(request.headers.get('authorization')||'').replace(/^Bearer /,'');
  if(secret.length<24||Buffer.byteLength(given)!==Buffer.byteLength(secret)||!timingSafeEqual(Buffer.from(given),Buffer.from(secret)))
    return respond({ok:false,error:'Unauthorized cron request.'},401);
  if(!databaseConfigured()||!process.env.ENCRYPTION_KEY)return respond({ok:false,error:'Deployment credentials missing.'},503);
  try{await ensureSchema();return respond({ok:true,...await runDailyCron()});}
  catch(e){console.error('daily digest cron error:',String(e?.message||e).slice(0,160));return respond({ok:false,error:'Daily digest service failed. Check server logs.'},503);}
}
export const runtime='nodejs';
