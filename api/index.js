import { ensureSchema, query, audit, databaseConfigured } from '../lib/db.js';
import { encrypt, decrypt, sha256, randomSecret } from '../lib/crypto.js';
import { signup, login, currentUser, newSession, sessionCookie, logout, verifyRequestOrigin } from '../lib/auth.js';
import { invokeCloudflare, credentialsFor, DEFAULT_MODEL, MODELS, isModelAllowed, composePrompt } from '../lib/ai.js';
import { loadChannel, parseMetaMessages, verifyMetaSignature } from '../lib/channels.js';
import { prefFor, threadStatus, ingestMessage, manualReply, processThread } from '../lib/pipeline.js';
import { featuresForUser, channelAvailability, featureIsOn, requireChannelFeature, requireFeature, canRegister } from '../lib/features.js';
import { getMessagePage } from '../lib/history.js';
import { insightsSettings, setInsightsSettings, listDigests, getDigest, generateDailyDigest, contactMemory, checkDigestDate } from '../lib/insights.js';
import { activeLessons, listLessons, saveLesson, normalizeLesson, setLessonEnabled, deleteLesson } from '../lib/coach.js';
import { verifyPairingUpdate, verifyEncryptedLogin, pairingView } from '../lib/pairing.js';
import { GLOBAL_ADMIN_EMAIL, adminPasswordConfigured, loginGlobalAdmin } from '../lib/global-admin.js';
import { requireAdmin, adminSummary, adminUsers, adminUser, adminFlags, adminActivity, setGlobalFlag, setUserFlag, setUserStatus } from '../lib/admin.js';

const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...headers}});
const fail=(message,status=400)=>json({ok:false,error:message},status);
const plain=(body,status=200)=>new Response(String(body),{status,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
const validPlatform=x=>['whatsapp','instagram'].includes(x);
const concise=(x,max=500)=>typeof x==='string'?x.trim().slice(0,max):'';
const publicAppUrl=(request)=> (process.env.APP_URL||new URL(request.url).origin).replace(/\/$/,'');
function requirements(){
  return {database:databaseConfigured(),encryption:/^[0-9a-f]{64}$/i.test(process.env.ENCRYPTION_KEY||'')};
}
async function readBody(request,max=150000){
  const raw=await request.text();
  if(Buffer.byteLength(raw)>max) throw Object.assign(new Error('Request body too large.'),{status:413});
  try{return raw?JSON.parse(raw):{};}catch{throw Object.assign(new Error('Invalid JSON.'),{status:400});}
}
async function requireUser(request){
  const user=await currentUser(request);
  if(!user) throw Object.assign(new Error('Please sign in.'),{status:401});
  if(user.status!=='active') throw Object.assign(new Error('This account is suspended.'),{status:403});
  return user;
}
async function authenticateBridge(request){
  const value=request.headers.get('authorization')||'';
  if(!/^Bearer [0-9a-f]{64}$/i.test(value)) throw Object.assign(new Error('Invalid companion access key.'),{status:401});
  const keyHash=sha256(value.slice(7));
  const rows=await query(`SELECT p.user_id FROM rp_preferences p JOIN rp_users u ON u.id=p.user_id WHERE p.bridge_key_hash=$1 AND u.status='active'`,[keyHash]);
  if(!rows.length) throw Object.assign(new Error('Companion access key was revoked or is incorrect.'),{status:401});
  return rows[0].user_id;
}
async function bootstrap(request,user){
  const [pref,cf,channels,stats,events,features,insights]=await Promise.all([
    prefFor(user.id),
    query('SELECT account_id,model,checked_at,last_error FROM rp_cloudflare WHERE user_id=$1',[user.id]),
    query(`SELECT platform,mode,provider_id,enabled,last_seen_at,last_error,webhook_key,token_cipher,verify_token_cipher FROM rp_channels WHERE user_id=$1 ORDER BY platform`,[user.id]),
    query(`SELECT COUNT(*)::int AS conversations,(SELECT COUNT(*)::int FROM rp_messages WHERE user_id=$1 AND direction='incoming') AS inbound,(SELECT COUNT(*)::int FROM rp_messages WHERE user_id=$1 AND direction='outgoing' AND status='sent') AS sent,(SELECT COUNT(*)::int FROM rp_messages WHERE user_id=$1 AND direction='outgoing' AND status='queued') AS queued FROM rp_threads WHERE user_id=$1`,[user.id]),
    query(`SELECT severity,event,detail,created_at FROM rp_events WHERE user_id=$1 ORDER BY id DESC LIMIT 8`,[user.id]),
    featuresForUser(user.id),
    insightsSettings(user.id)
  ]);
  const channelsSafe=channels.map(ch=>({platform:ch.platform,mode:ch.mode,providerId:ch.provider_id,enabled:ch.enabled,
    configured:ch.mode==='companion'?true:Boolean(ch.token_cipher&&ch.provider_id),
    lastSeen:ch.last_seen_at,lastError:ch.last_error,
    webhookUrl:`${publicAppUrl(request)}/api?op=webhook&key=${encodeURIComponent(ch.webhook_key)}`,
    verifyToken:ch.verify_token_cipher?decrypt(ch.verify_token_cipher):''}));
  const {bridge_key_hash:_bridgeKeyHash,...safePref}=pref;
  return json({ok:true,user:{id:user.id,name:user.name,email:user.email,role:user.role,adminVerified:user.admin_verified===true},features,preferences:safePref,
    cloudflare:cf[0]?{configured:true,accountId:cf[0].account_id,model:cf[0].model,checkedAt:cf[0].checked_at,lastError:cf[0].last_error}:{configured:false,model:DEFAULT_MODEL},
    channels:channelsSafe,insights,stats:stats[0]||{conversations:0,inbound:0,sent:0,queued:0},events,models:MODELS,
    connectorNote:'Personal WhatsApp / Instagram accounts need a running Windows companion; Netlify alone cannot host an always-on personal-account session.'});
}

async function webhook(request,method,url){
  const key=String(url.searchParams.get('key')||'');
  if(!/^[0-9a-f]{48}$/i.test(key)) return plain('Not found',404);
  const records=await query(`SELECT c.* FROM rp_channels c JOIN rp_users u ON u.id=c.user_id
    WHERE c.webhook_key=$1 AND c.mode=$2 AND u.status='active'`,[key,'official']);
  const ch=records[0];
  if(!ch) return plain('Not found',404);
  // Verification GET is allowed so a configured integration can be re-enabled later.
  // Incoming delivery is acknowledged but never processed when a feature is administratively off.
  if(method==='GET'){
    const mode=url.searchParams.get('hub.mode');const token=url.searchParams.get('hub.verify_token');
    const challenge=url.searchParams.get('hub.challenge')||'';
    if(mode==='subscribe' && token && ch.verify_token_cipher && token===decrypt(ch.verify_token_cipher)) return plain(challenge,200);
    return plain('Forbidden',403);
  }
  const available=channelAvailability(await featuresForUser(ch.user_id),ch.platform,ch.mode);
  if(!available.ok) return plain('EVENT_RECEIVED');
  const raw=await request.text();
  if(Buffer.byteLength(raw)>262144) return plain('Payload too large',413);
  const secret=ch.app_secret_cipher?decrypt(ch.app_secret_cipher):'';
  if(!verifyMetaSignature(raw,request.headers.get('x-hub-signature-256'),secret)) return plain('Bad signature',401);
  let body;
  try{body=JSON.parse(raw);}catch{return plain('Bad JSON',400);}
  const messages=parseMetaMessages(body,ch.platform,ch.provider_id).slice(0,8);
  await query('UPDATE rp_channels SET last_seen_at=now(),last_error=NULL WHERE id=$1',[ch.id]);
  // Real message processing occurs before acknowledgment; external retries are deduplicated by message ID.
  // Deployers with high webhook volume should add a durable job queue and a worker service.
  await Promise.allSettled(messages.map(async m => {
    try { await ingestMessage(ch.user_id,m); }
    catch(e) { await audit(ch.user_id,'webhook_processing_failed',e.message,'error'); }
  }));
  return plain('EVENT_RECEIVED');
}
async function bridgeApi(request,method,op,url){
  const userId=await authenticateBridge(request);
  const platform=concise(method==='GET'?url.searchParams.get('platform'):'',20);
  // Unofficial companion updates live pairing status. QR is encrypted at rest and short lived.
  if(op==='bridge-status' && method==='POST'){
    const data=verifyPairingUpdate(await readBody(request,125000));
    const ch=await loadChannel(userId,data.platform);
    if(!ch||ch.mode!=='companion'||!ch.enabled) return fail('Enable the personal-account channel in Connections first.',409);
    await requireChannelFeature(userId,data.platform,'companion');
    await query(`INSERT INTO rp_companion_pairing(user_id,platform,status,qr_cipher,public_key,account,error,expires_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,CASE WHEN $4::text IS NULL THEN NULL ELSE now()+interval '75 seconds' END,now())
      ON CONFLICT(user_id,platform) DO UPDATE SET status=$3,qr_cipher=$4,public_key=$5,
        account=CASE WHEN $6='' THEN rp_companion_pairing.account ELSE $6 END,
        error=$7,expires_at=CASE WHEN $4::text IS NULL THEN NULL ELSE now()+interval '75 seconds' END,updated_at=now()`,
      [userId,data.platform,data.status,data.qr?encrypt(data.qr):null,data.publicKey||null,data.account,data.error]);
    await query('UPDATE rp_channels SET last_seen_at=now() WHERE id=$1',[ch.id]);
    return json({ok:true});
  }
  // One-time encrypted Instagram login envelope is claimed only by that user's running companion.
  if(op==='bridge-auth-next' && method==='GET'){
    if(platform!=='instagram') return fail('Invalid login channel.');
    const ch=await loadChannel(userId,platform);
    if(!ch||ch.mode!=='companion'||!ch.enabled) return fail('Enable personal Instagram first.',409);
    await requireChannelFeature(userId,platform,'companion');
    const rows=await query(`WITH request AS (
      SELECT id FROM rp_companion_auth_requests WHERE user_id=$1 AND platform='instagram'
      AND state='pending' AND expires_at>now() ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED
    ) UPDATE rp_companion_auth_requests a SET state='claimed' FROM request WHERE a.id=request.id
      RETURNING a.encrypted_command`,[userId]);
    return json({ok:true,command:rows[0]?.encrypted_command||null});
  }
  if(op==='bridge-poll'){
    if(!validPlatform(platform)) return fail('Invalid platform.');
    const ch=await loadChannel(userId,platform);
    if(!ch||ch.mode!=='companion') return fail('Configure this channel for Personal account (companion) first.',409);
    const featureMap=await requireChannelFeature(userId,platform,'companion');
    await query('UPDATE rp_channels SET last_seen_at=now() WHERE id=$1',[ch.id]);
    const exhausted=await query(`UPDATE rp_outbox SET status='failed',error='Delivery retry limit reached.' WHERE user_id=$1 AND platform=$2 AND status IN ('queued','leased') AND attempts>=5 RETURNING message_id`,[userId,platform]);
    for(const failed of exhausted){await query(`UPDATE rp_messages SET status='failed',error='Companion delivery retry limit reached.' WHERE id=$1`,[failed.message_id]);}
    const rows=await query(`WITH picked AS (
      SELECT q.id FROM rp_outbox q JOIN rp_messages m ON m.id=q.message_id
      WHERE q.user_id=$1 AND q.platform=$2
      AND (q.status='queued' OR (q.status='leased' AND q.lease_until<now()))
      AND q.attempts<5
      AND ((m.source='ai' AND $3::boolean) OR (m.source='manual' AND $4::boolean))
      ORDER BY q.created_at LIMIT 5 FOR UPDATE OF q SKIP LOCKED
    ) UPDATE rp_outbox q SET status='leased',attempts=q.attempts+1,lease_until=now()+interval '90 seconds'
    FROM picked WHERE q.id=picked.id RETURNING q.id,q.sender_id,q.body,q.attempts`,
    [userId,platform,featureIsOn(featureMap,'ai_auto_reply'),featureIsOn(featureMap,'manual_replies')]);
    return json({ok:true,jobs:rows});
  }
  const data=await readBody(request,10000);
  if(!validPlatform(data.platform)) return fail('Invalid platform.');
  const ch=await loadChannel(userId,data.platform);
  if(!ch||ch.mode!=='companion') return fail('This channel is not configured for Personal account (companion).',409);
  if(op==='bridge-in') await requireChannelFeature(userId,data.platform,'companion');
  await query('UPDATE rp_channels SET last_seen_at=now() WHERE id=$1',[ch.id]);
  if(op==='bridge-in'){
    const text=concise(data.text,3500),senderId=concise(data.senderId,200),externalId=concise(data.externalId,220);
    if(!text||!senderId||!externalId) return fail('Missing text, senderId or externalId.');
    return json({ok:true,result:await ingestMessage(userId,{platform:data.platform,senderId,displayName:concise(data.displayName,100)||'Unknown',text,externalId})});
  }
  if(op==='bridge-ack'){
    const id=concise(data.jobId,80),success=data.success===true;
    const rows=await query(`UPDATE rp_outbox SET status=$4,lease_until=NULL,error=$5
      WHERE id=$1 AND user_id=$2 AND platform=$3 AND status='leased' RETURNING message_id`,
      [id,userId,data.platform,success?'sent':'failed',success?null:concise(data.error,230)||'Sending failed']);
    if(!rows.length) return fail('No leased job with this ID.',409);
    await query('UPDATE rp_messages SET status=$2,external_id=$3,error=$4 WHERE id=$1',[
      rows[0].message_id,success?'sent':'failed',success?concise(data.externalId,220)||null:null,success?null:concise(data.error,230)||'Sending failed']);
    await audit(userId,success?'bridge_sent':'bridge_failed',`${data.platform}: ${success?'delivered':'send failed'}`,success?'info':'error');
    return json({ok:true});
  }
  return fail('Unknown companion action.',404);
}

async function adminApi(request,method,op,url,user){
  requireAdmin(user); // all admin routes must use server-side role authorization
  if(method==='GET'&&op==='admin-summary') return json({ok:true,data:await adminSummary()});
  if(method==='GET'&&op==='admin-users')return json({ok:true,...await adminUsers({q:url.searchParams.get('q'),status:url.searchParams.get('status'),page:url.searchParams.get('page'),limit:url.searchParams.get('limit')})});
  if(method==='GET'&&op==='admin-user')return json({ok:true,...await adminUser(concise(url.searchParams.get('id'),80))});
  if(method==='GET'&&op==='admin-flags')return json({ok:true,flags:await adminFlags()});
  if(method==='GET'&&op==='admin-activity')return json({ok:true,...await adminActivity({q:url.searchParams.get('q'),userId:url.searchParams.get('userId'),severity:url.searchParams.get('severity'),source:url.searchParams.get('source'),page:url.searchParams.get('page'),limit:url.searchParams.get('limit')})});
  if(method==='POST'&&op==='admin-flag'){
    const data=await readBody(request,4000);
    return json({ok:true,result:await setGlobalFlag(user,concise(data.key,60),data.enabled,data.reason)});
  }
  if(method==='POST'&&op==='admin-user-flag'){
    const data=await readBody(request,4000);
    return json({ok:true,result:await setUserFlag(user,concise(data.userId,80),concise(data.key,60),data.enabled===undefined?null:data.enabled,data.reason)});
  }
  if(method==='POST'&&op==='admin-user-status'){
    const data=await readBody(request,4000);
    return json({ok:true,result:await setUserStatus(user,concise(data.userId,80),concise(data.status,20),data.reason)});
  }
  return fail('Unknown administration endpoint.',404);
}
async function handle(request,method){
  const url=new URL(request.url);const op=url.searchParams.get('op')||'health';
  if(method==='GET' && op==='health') return json({ok:true,name:'ReplyPilot Cloud',version:'1.9.0',configured:requirements()});
  if(!requirements().database||!requirements().encryption) return fail('Deployment setup incomplete: configure DATABASE_URL and ENCRYPTION_KEY in Netlify, then redeploy.',503);
  await ensureSchema();
  if(op==='webhook' && (method==='GET'||method==='POST')) return webhook(request,method,url);
  if(['bridge-in','bridge-ack','bridge-poll','bridge-status','bridge-auth-next'].includes(op)) return bridgeApi(request,method,op,url);
  if(method==='POST') verifyRequestOrigin(request);
  if(method==='GET' && op==='admin-config') {
    return json({ok:true,adminEmail:GLOBAL_ADMIN_EMAIL,passwordConfigured:adminPasswordConfigured()});
  }
  if(method==='POST' && op==='admin-login') {
    const data=await readBody(request,3000);
    const user=await loginGlobalAdmin(data.email,data.password);
    const token=await newSession(user.id,{adminVerified:true});
    return json({ok:true,user:{id:user.id,name:user.name,email:user.email,role:user.role}},200,
      {'set-cookie':sessionCookie(request,token)});
  }

  if(method==='POST' && op==='register') {
    if(!await canRegister()) return fail('New registrations are temporarily disabled by the platform administrator.',403);
    const data=await readBody(request,6000);
    const user=await signup(data);
    const token=await newSession(user.id);
    await audit(user.id,'account_created','Account created');
    return json({ok:true,user:{id:user.id,name:user.name,email:user.email}},201,{'set-cookie':sessionCookie(request,token)});
  }
  if(method==='POST' && op==='login') {
    const data=await readBody(request,6000);
    const user=await login(data.email,data.password);
    const token=await newSession(user.id);
    await audit(user.id,'login_success','Account signed in');
    return json({ok:true,user:{id:user.id,name:user.name,email:user.email,role:user.role}},200,{'set-cookie':sessionCookie(request,token)});
  }
  const user=await requireUser(request);
  if(op.startsWith('admin-'))return adminApi(request,method,op,url,user);
  if(method==='POST' && op==='logout') {await audit(user.id,'logout','Account signed out');await logout(request);return json({ok:true},200,{'set-cookie':sessionCookie(request,'',true)});}
  if(method==='GET' && op==='bootstrap') {
    await query(`UPDATE rp_users SET last_seen_at=now() WHERE id=$1 AND (last_seen_at IS NULL OR last_seen_at<now()-interval '5 minutes')`,[user.id]);
    return bootstrap(request,user);
  }
  if(method==='GET' && op==='inbox') {
    const platform=concise(url.searchParams.get('platform'),20);
    const rows=await query(`SELECT t.*,last_m.body AS last_body,last_m.direction AS last_direction,last_m.status AS last_status,
      (SELECT COUNT(*)::int FROM rp_messages WHERE thread_id=t.id) AS message_count
      FROM rp_threads t LEFT JOIN LATERAL (SELECT body,direction,status FROM rp_messages WHERE thread_id=t.id ORDER BY created_at DESC,id DESC LIMIT 1) last_m ON TRUE
      WHERE t.user_id=$1 AND ($2='' OR t.platform=$2) ORDER BY t.last_activity DESC LIMIT 150`,[user.id,validPlatform(platform)?platform:'']);
    const cf=await query('SELECT 1 FROM rp_cloudflare WHERE user_id=$1',[user.id]);
    const pref=await prefFor(user.id);
    const [channels,features]=await Promise.all([query('SELECT platform,mode,enabled FROM rp_channels WHERE user_id=$1',[user.id]),featuresForUser(user.id)]);
    const conversations=rows.map(t=>({id:t.id,platform:t.platform,senderId:t.sender_id,displayName:t.display_name,allowed:t.allowed,handoff:t.handoff,
      lastError:t.last_error,lastActivity:t.last_activity,lastBody:t.last_body,lastDirection:t.last_direction,lastStatus:t.last_status,messageCount:t.message_count,
      eligibility:(()=>{if(!featureIsOn(features,'ai_auto_reply'))return 'Paused by platform admin';if(!pref?.auto_enabled)return 'AI globally paused';if(!cf.length)return 'Cloudflare not connected';const ch=channels.find(c=>c.platform===t.platform);if(!ch?.enabled)return 'Channel disabled';const allowed=channelAvailability(features,t.platform,ch.mode);if(!allowed.ok)return allowed.text;if(t.handoff)return 'Human takeover';if(pref.pilot_mode&&!t.allowed)return 'Contact not allowed (Pilot Mode)';return ch.mode==='companion'?'AI enabled · companion delivery':'AI enabled · official API';})()}));
    return json({ok:true,conversations});
  }
  if(method==='GET' && op==='thread'){
    const id=concise(url.searchParams.get('id'),80);
    const t=(await query('SELECT * FROM rp_threads WHERE id=$1 AND user_id=$2',[id,user.id]))[0];
    if(!t)return fail('Conversation not found.',404);
    const page=await getMessagePage(user.id,id,url.searchParams.get('cursor'));
    const features=await featuresForUser(user.id);
    const memory=featureIsOn(features,'contact_memory')?await contactMemory(user.id,id):'';
    return json({ok:true,thread:t,...page,status:await threadStatus(user.id,t),contactMemory:memory});
  }
  if(method==='POST' && op==='thread-update'){
    const data=await readBody(request,5000);
    const id=concise(data.id,80);
    const t=(await query('SELECT * FROM rp_threads WHERE id=$1 AND user_id=$2',[id,user.id]))[0];
    if(!t)return fail('Conversation not found.',404);
    const allow=data.allowed===undefined?t.allowed:data.allowed===true;
    const handoff=data.handoff===undefined?t.handoff:data.handoff===true;
    await query('UPDATE rp_threads SET allowed=$3,handoff=$4 WHERE id=$1 AND user_id=$2',[id,user.id,allow,handoff]);
    await audit(user.id,'contact_settings',`Updated ${t.platform} contact controls`);
    return json({ok:true});
  }
  if(method==='POST' && op==='manual-reply'){
    const data=await readBody(request,5000);
    const text=concise(data.text,1000);
    if(!text)return fail('Write a message first.');
    const result=await manualReply(user.id,concise(data.threadId,80),text);
    return json({ok:true,result});
  }
  if(method==='POST' && op==='retry'){
    const data=await readBody(request,3000);
    const t=(await query('SELECT id FROM rp_threads WHERE user_id=$1 AND id=$2',[user.id,concise(data.threadId,80)]))[0];
    if(!t)return fail('Conversation not found.',404);
    const result=await processThread(user.id,t.id,{retry:true});
    await audit(user.id,'reply_retry',`Manual retry requested: ${result.status}`);
    return json({ok:true,result});
  }
  if(method==='GET' && op==='insight-settings'){
    await requireFeature(user.id,'daily_insights');
    return json({ok:true,settings:await insightsSettings(user.id)});
  }
  if(method==='POST' && op==='insight-settings'){
    await requireFeature(user.id,'daily_insights');
    const data=await readBody(request,2500);
    const settings=await setInsightsSettings(user.id,{timezone:concise(data.timezone,64),enabled:data.enabled,memoryEnabled:data.memoryEnabled});
    await audit(user.id,'insight_settings',`Daily AI summaries ${settings.enabled?'enabled':'paused'} (${settings.timezone})`);
    return json({ok:true,settings});
  }
  if(method==='GET' && op==='digest-list'){
    await requireFeature(user.id,'daily_insights');
    return json({ok:true,digests:await listDigests(user.id)});
  }
  if(method==='GET' && op==='digest-get'){
    await requireFeature(user.id,'daily_insights');
    const settings=await insightsSettings(user.id);
    const date=concise(url.searchParams.get('date'),10);
    checkDigestDate(date,settings.timezone);
    return json({ok:true,digest:await getDigest(user.id,date)});
  }
  if(method==='POST' && op==='digest-generate'){
    await requireFeature(user.id,'daily_insights');
    const data=await readBody(request,2000);
    if(data.force!==undefined && typeof data.force!=='boolean')return fail('Invalid regenerate option.');
    const {report,reused}=await generateDailyDigest(user.id,concise(data.date,10)||null,{force:data.force===true});
    return json({ok:true,digest:report,reused});
  }
  if(method==='POST' && op==='preferences'){
    const data=await readBody(request,16000);
    const business=concise(data.businessName,100)||'My business';
    const prompt=concise(data.prompt,4000)||'Be helpful and concise. Never invent business details.';
    const knowledge=concise(data.knowledge,6500);
    const tone=concise(data.tone,70)||'Friendly & concise';
    const maxReplyTokens=Math.max(50,Math.min(400,Number(data.maxReplyTokens)||170));
    await query(`UPDATE rp_preferences SET business_name=$2,prompt=$3,knowledge=$4,tone=$5,
      auto_enabled=$6,pilot_mode=$7,max_reply_tokens=$8,updated_at=now() WHERE user_id=$1`,
      [user.id,business,prompt,knowledge,tone,data.autoEnabled===true,data.pilotMode!==false,maxReplyTokens]);
    await audit(user.id,'preferences_updated','AI settings saved');
    return json({ok:true});
  }
  if(method==='POST' && (op==='cloudflare-test'||op==='cloudflare-save'||op==='ai-playground')){
    const data=await readBody(request,25000);
    let creds;
    if(op==='ai-playground' || (op==='cloudflare-test' && !data.token)) creds=await credentialsFor(user.id);
    else{
      const accountId=concise(data.accountId,80),token=concise(data.token,500);
      const model=concise(data.model,100)||DEFAULT_MODEL;
      if(!isModelAllowed(model))return fail('Choose a supported model.');
      creds={accountId,token,model};
    }
    if(op==='ai-playground') await requireFeature(user.id,'ai_playground');
    const storedPref=await prefFor(user.id);
    // Test the current, potentially unsaved assistant form without changing live settings.
    const draft=op==='ai-playground' && data.draft && typeof data.draft==='object' ? data.draft : null;
    const pref=draft?{
      ...storedPref,
      business_name:concise(draft.businessName,100)||storedPref.business_name,
      prompt:concise(draft.prompt,4000)||storedPref.prompt,
      knowledge:concise(draft.knowledge,6500),
      tone:concise(draft.tone,70)||storedPref.tone,
      max_reply_tokens:Math.max(50,Math.min(400,Number(draft.maxReplyTokens)||170))
    }:storedPref;
    const prompt=op==='ai-playground'?concise(data.message,2000):'Say exactly: Cloudflare connection successful.';
    if(!prompt)return fail('Enter a test message.');
    const lessons=op==='ai-playground'?await activeLessons(user.id):[];
    let temporaryLesson=[];
    if(op==='ai-playground' && data.previewLesson) {
      await requireFeature(user.id,'ai_coaching');
      temporaryLesson=[normalizeLesson(data.previewLesson)];
    }
    const result=await invokeCloudflare({...creds,messages:composePrompt(pref,[{direction:'incoming',body:prompt}],[...temporaryLesson,...lessons]),maxTokens:op==='ai-playground'?pref.max_reply_tokens:100});
    if(op==='cloudflare-test')await audit(user.id,'cloudflare_test',`Model tested: ${creds.model}`);
    if(op==='ai-playground')await audit(user.id,'ai_playground',`Model tested: ${creds.model}`);
    if(op==='cloudflare-save'){
      await query(`INSERT INTO rp_cloudflare(user_id,account_id,token_cipher,model,checked_at) VALUES ($1,$2,$3,$4,now())
        ON CONFLICT(user_id) DO UPDATE SET account_id=EXCLUDED.account_id,token_cipher=EXCLUDED.token_cipher,model=EXCLUDED.model,checked_at=now(),last_error=NULL,updated_at=now()`,
        [user.id,creds.accountId,encrypt(creds.token),creds.model]);
      await audit(user.id,'cloudflare_connected',`Model: ${creds.model}`);
    }
    return json({ok:true,reply:result,model:creds.model,saved:op==='cloudflare-save',preview:temporaryLesson.length>0});
  }
  if(method==='GET' && op==='coach-list') {
    await requireFeature(user.id,'ai_coaching');
    return json({ok:true,lessons:await listLessons(user.id)});
  }
  if(method==='POST' && op==='coach-save') {
    await requireFeature(user.id,'ai_coaching');
    const lesson=await saveLesson(user.id,await readBody(request,5500));
    await audit(user.id,'ai_lesson_created','Assistant teaching note saved');
    return json({ok:true,lesson},201);
  }
  if(method==='POST' && op==='coach-toggle') {
    await requireFeature(user.id,'ai_coaching');
    const data=await readBody(request,1000);
    const lesson=await setLessonEnabled(user.id,concise(data.id,80),data.enabled);
    await audit(user.id,'ai_lesson_toggled',`Assistant teaching note ${lesson.enabled?'enabled':'disabled'}`);
    return json({ok:true,lesson});
  }
  if(method==='POST' && op==='coach-delete') {
    await requireFeature(user.id,'ai_coaching');
    const data=await readBody(request,1000);
    await deleteLesson(user.id,concise(data.id,80));
    await audit(user.id,'ai_lesson_deleted','Assistant teaching note deleted');
    return json({ok:true});
  }
  // Website-only pairing controls. The companion must still be running on a trusted device.
  if(method==='GET' && op==='companion-status'){
    const platform=concise(url.searchParams.get('platform'),20);
    if(!validPlatform(platform)) return fail('Invalid platform.');
    const ch=await loadChannel(user.id,platform);
    if(!ch||ch.mode!=='companion'||!ch.enabled) return json({ok:true,pairing:{status:'not_enabled',online:false}});
    const rows=await query(`SELECT status,qr_cipher,public_key,account,error,expires_at,updated_at
      FROM rp_companion_pairing WHERE user_id=$1 AND platform=$2`,[user.id,platform]);
    const view=pairingView(rows[0]);
    if(view.hasQr && rows[0]?.qr_cipher){view.qrDataUrl=decrypt(rows[0].qr_cipher);delete view.hasQr;}
    return json({ok:true,pairing:view});
  }
  if(method==='POST' && op==='companion-ig-login'){
    const ch=await loadChannel(user.id,'instagram');
    if(!ch||ch.mode!=='companion'||!ch.enabled) return fail('Enable personal Instagram first.',409);
    await requireChannelFeature(user.id,'instagram','companion');
    const data=await readBody(request,9000);
    // The cloud only sees ciphertext; no Instagram username, password or 2FA plaintext.
    const encrypted=verifyEncryptedLogin(data.encrypted);
    const [pairing]=await query(`SELECT status,updated_at,public_key FROM rp_companion_pairing
      WHERE user_id=$1 AND platform='instagram'`,[user.id]);
    if(!pairing?.public_key||!['login_required','login_failed'].includes(pairing.status)||Date.now()-new Date(pairing.updated_at).getTime()>90000)
      return fail('Start the Instagram Windows companion and wait for Login ready.',409);
    const attempts=await query(`SELECT COUNT(*)::int AS count FROM rp_companion_auth_requests
      WHERE user_id=$1 AND created_at>now()-interval '10 minutes'`,[user.id]);
    if(Number(attempts[0]?.count||0)>=5) return fail('Too many login requests. Try again in 10 minutes.',429);
    await query(`INSERT INTO rp_companion_auth_requests(user_id,platform,encrypted_command)
      VALUES ($1,'instagram',$2::jsonb)`,[user.id,JSON.stringify(encrypted)]);
    // No login data is included in audit logs or response.
    await audit(user.id,'instagram_login_requested','Encrypted login request sent to local companion.');
    return json({ok:true,queued:true});
  }
  if(method==='POST' && op==='channel-save'){
    const data=await readBody(request,6000);
    const platform=concise(data.platform,20),mode=concise(data.mode,20);
    if(!validPlatform(platform)||!['companion','official'].includes(mode))return fail('Choose a valid platform and connection mode.');
    if(data.enabled===true)await requireChannelFeature(user.id,platform,mode);
    const current=await loadChannel(user.id,platform);
    const switching=current&&current.mode!==mode;
    const providerId=mode==='official'?concise(data.providerId,70):'';
    if(mode==='official' && !/^\d{5,30}$/.test(providerId))return fail('Enter a valid Meta phone-number ID or Instagram professional account ID.');
    let tokenCipher=mode==='official'&&!switching?current?.token_cipher:null;
    let secretCipher=mode==='official'&&!switching?current?.app_secret_cipher:null;
    const token=concise(data.accessToken,1000),appSecret=concise(data.appSecret,300);
    if(mode==='official' && token)tokenCipher=encrypt(token);
    if(mode==='official' && appSecret)secretCipher=encrypt(appSecret);
    if(mode==='official'&&(!tokenCipher||!secretCipher))return fail('Provide the access token and Meta App Secret to verify and send webhooks.');
    const verifyCipher=mode==='official'&&current?.verify_token_cipher&&!switching?current.verify_token_cipher:encrypt(randomSecret(20));
    const webhookKey=current?.webhook_key||randomSecret(24);
    await query(`INSERT INTO rp_channels(user_id,platform,mode,provider_id,token_cipher,app_secret_cipher,verify_token_cipher,webhook_key,enabled)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT(user_id,platform) DO UPDATE SET mode=$3,provider_id=$4,token_cipher=$5,app_secret_cipher=$6,verify_token_cipher=$7,enabled=$9,updated_at=now(),last_seen_at=CASE WHEN rp_channels.mode=$3 THEN rp_channels.last_seen_at ELSE NULL END,last_error=NULL`,
      [user.id,platform,mode,providerId,tokenCipher,secretCipher,verifyCipher,webhookKey,data.enabled===true]);
    await audit(user.id,'channel_updated',`${platform} configured in ${mode} mode; ${data.enabled===true?'enabled':'disabled'}`);
    return json({ok:true,webhookUrl:`${publicAppUrl(request)}/api?op=webhook&key=${webhookKey}`,verifyToken:decrypt(verifyCipher)});
  }
  if(method==='POST' && op==='bridge-key'){
    const value=randomSecret();
    await query('UPDATE rp_preferences SET bridge_key_hash=$2 WHERE user_id=$1',[user.id,sha256(value)]);
    // A rotated access key immediately invalidates outstanding QR and login exchange data.
    await query('DELETE FROM rp_companion_auth_requests WHERE user_id=$1',[user.id]);
    await query('DELETE FROM rp_companion_pairing WHERE user_id=$1',[user.id]);
    await audit(user.id,'companion_key_rotated','A companion key was generated; any previous key is revoked.');
    return json({ok:true,key:value,apiUrl:`${publicAppUrl(request)}/api`});
  }
  if(method==='GET' && op==='activity') {
    const rows=await query(`SELECT severity,event,detail,created_at FROM rp_events WHERE user_id=$1 ORDER BY id DESC LIMIT 100`,[user.id]);
    return json({ok:true,events:rows});
  }
  return fail('Unknown API endpoint.',404);
}
async function endpoint(request,method){
  try{return await handle(request,method);}
  catch(err){
    const code=Number(err?.status)||(/ECONN|timeout|Cloudflare is unreachable/.test(err?.message||'')?502:500);
    const safe=(err?.message||'Unexpected error').slice(0,300);
    console.error('ReplyPilot request failed', {op:new URL(request.url).searchParams.get('op'),status:code,reason:safe});
    // Do not reflect raw SQL/database errors to people using the hosted app.
    if(code>=500 && !/^(Cloudflare AI error|Cloudflare is unreachable|Meta delivery failed|Cloudflare returned no text|Cloudflare AI is not configured|Server configuration|Global Admin is not configured)/.test(safe))
      return fail('Server error. Check your Netlify function logs, Neon connection and environment variables.',503);
    return fail(safe,code);
  }
}
export const GET=(req)=>endpoint(req,'GET');
export const POST=(req)=>endpoint(req,'POST');
export const runtime='nodejs';
