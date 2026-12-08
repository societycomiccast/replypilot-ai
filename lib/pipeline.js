import { query, audit } from './db.js';
import { credentialsFor, invokeCloudflare, composePrompt } from './ai.js';
import { loadChannel, sendOfficial } from './channels.js';
import { activeLessons } from './coach.js';
import { contactMemory } from './insights.js';
import { featuresForUser, featureIsOn, channelAvailability, requireChannelFeature, requireFeature } from './features.js';

export function eligibility({preferences,cloudflareConfigured,channel,thread,features}) {
  if(features && !featureIsOn(features,'ai_auto_reply')) return {ok:false,code:'admin_ai_off',text:'AI auto-replies are disabled by the platform administrator.'};
  if(features && channel?.mode){const availability=channelAvailability(features,channel.platform,channel.mode);if(!availability.ok)return availability;}
  if(!preferences?.auto_enabled) return {ok:false,code:'ai_paused',text:'Global AI auto-reply is OFF.'};
  if(!cloudflareConfigured) return {ok:false,code:'no_ai',text:'Cloudflare AI is not configured.'};
  if(!channel?.enabled) return {ok:false,code:'channel_off',text:'This channel is not connected/enabled.'};
  if(thread?.handoff) return {ok:false,code:'human',text:'Human takeover is active for this contact.'};
  if(preferences?.pilot_mode && !thread?.allowed) return {ok:false,code:'pilot',text:'Pilot mode: allow this sender to enable replies.'};
  return {ok:true,code:'ready',text:channel.mode==='companion'?'AI ready. Companion must be online to deliver messages.':'AI ready; replies will be sent through the official API.'};
}
export async function prefFor(userId) {
  let pref=(await query('SELECT * FROM rp_preferences WHERE user_id=$1',[userId]))[0];
  if(!pref){
    await query('INSERT INTO rp_preferences(user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',[userId]);
    pref=(await query('SELECT * FROM rp_preferences WHERE user_id=$1',[userId]))[0];
  }
  return pref;
}
export async function threadStatus(userId,thread) {
  const [pref,cf,ch,features]=await Promise.all([
    prefFor(userId),query('SELECT 1 FROM rp_cloudflare WHERE user_id=$1',[userId]),loadChannel(userId,thread.platform),featuresForUser(userId)
  ]);
  return eligibility({preferences:pref,cloudflareConfigured:cf.length>0,channel:ch,thread,features});
}
export async function deliverMessage({userId,channel,messageId,senderId,body,source='ai'}) {
  await requireChannelFeature(userId,channel.platform,channel.mode);
  await requireFeature(userId,source==='manual'?'manual_replies':'ai_auto_reply');
  if(channel.mode==='companion') {
    await query(`INSERT INTO rp_outbox(user_id,platform,message_id,sender_id,body) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (message_id) DO UPDATE SET status='queued', attempts=0,lease_until=NULL,error=NULL`,[userId,channel.platform,messageId,senderId,body]);
    return {status:'queued',detail:'Queued for the Windows companion. Delivery is not yet confirmed.'};
  }
  try {
    const remoteId=await sendOfficial(channel,senderId,body);
    await query(`UPDATE rp_messages SET status='sent',external_id=$2,error=NULL WHERE id=$1`,[messageId,remoteId||null]);
    return {status:'sent',detail:'Meta API accepted the message.'};
  } catch(error) {
    const detail=String(error.message||error).slice(0,240);
    await query(`UPDATE rp_messages SET status='failed',error=$2 WHERE id=$1`,[messageId,detail]);
    throw error;
  }
}
export async function processThread(userId,threadId,{retry=false}={}) {
  const locks=await query(`UPDATE rp_threads SET locked_until=now()+interval '45 seconds' WHERE id=$1 AND user_id=$2 AND (locked_until IS NULL OR locked_until<now()) RETURNING *`,[threadId,userId]);
  if(!locks.length) return {status:'busy',detail:'Another reply is already processing; refresh shortly.'};
  try {
    let result={status:'nothing',detail:'No new incoming message to answer.'};
    for(let i=0;i<3;i++) {
      const thread=(await query('SELECT * FROM rp_threads WHERE id=$1 AND user_id=$2',[threadId,userId]))[0];
      if(!thread) return {status:'not_found'};
      const [pref,cf,ch,features]=await Promise.all([prefFor(userId),query('SELECT 1 FROM rp_cloudflare WHERE user_id=$1',[userId]),loadChannel(userId,thread.platform),featuresForUser(userId)]);
      const eligible=eligibility({preferences:pref,cloudflareConfigured:cf.length>0,channel:ch,thread,features});
      if(!eligible.ok) return {status:'blocked',...eligible};
      const inbound=await query(`SELECT * FROM rp_messages WHERE user_id=$1 AND thread_id=$2 AND direction='incoming' ORDER BY created_at DESC,id DESC LIMIT 1`,[userId,threadId]);
      if(!inbound.length) return result;
      const last=inbound[0];
      const prior=await query(`SELECT * FROM rp_messages WHERE thread_id=$1 AND response_to_id=$2 AND source='ai'`,[threadId,last.id]);
      if(prior.length) {
        const msg=prior[0];
        if(msg.status==='failed' && retry) {
          await query('UPDATE rp_messages SET status=$2,error=NULL WHERE id=$1',[msg.id,'queued']);
          try { result=await deliverMessage({userId,channel:ch,messageId:msg.id,senderId:thread.sender_id,body:msg.body}); }
          catch(e) {await query('UPDATE rp_messages SET status=$2,error=$3 WHERE id=$1',[msg.id,'failed',String(e.message||e).slice(0,240)]);await audit(userId,'reply_failed',e.message,'error'); return {status:'failed',detail:e.message};}
          break;
        }
        return {status:msg.status,detail:msg.status==='sent'?'Already replied. Duplicate send prevented.':msg.status==='queued'?'Reply queued; awaiting connector.':'Previous reply failed. Use Retry to resend.',messageId:msg.id};
      }
      const recent=(await query("SELECT direction,body,status FROM rp_messages WHERE user_id=$1 AND thread_id=$2 AND (direction='incoming' OR status='sent') ORDER BY created_at DESC,id DESC LIMIT 20",[userId,threadId])).reverse();
      let generated;
      try {
        const [credentials,lessons,features]=await Promise.all([credentialsFor(userId),activeLessons(userId),featuresForUser(userId)]);
        const notes=featureIsOn(features,'contact_memory')?await contactMemory(userId,threadId):'';
        generated=await invokeCloudflare({...credentials,messages:composePrompt(pref,recent,lessons,notes),maxTokens:pref.max_reply_tokens});
      } catch(error) {
        const detail=String(error.message||error).slice(0,240);
        await query('UPDATE rp_threads SET last_error=$2 WHERE id=$1',[threadId,detail]);
        await audit(userId,'ai_failed',detail,'error');
        return {status:'failed',detail};
      }
      // A user may pause AI or take over while inference is running. Recheck before sending.
      const refreshed=(await query('SELECT handoff,allowed FROM rp_threads WHERE id=$1',[threadId]))[0];
      const [latestPref,latestFeatures,latestCh]=await Promise.all([prefFor(userId),featuresForUser(userId),loadChannel(userId,thread.platform)]);
      if(!eligibility({preferences:latestPref,cloudflareConfigured:true,channel:latestCh,thread:refreshed,features:latestFeatures}).ok) return {status:'blocked',detail:'AI, channel or admin settings changed while generating; no reply sent.'};
      const inserted=await query(`INSERT INTO rp_messages(user_id,thread_id,platform,direction,source,body,status,response_to_id)
        VALUES ($1,$2,$3,'outgoing','ai',$4,'queued',$5) ON CONFLICT DO NOTHING RETURNING *`,[userId,threadId,thread.platform,generated,last.id]);
      if(!inserted.length) return {status:'duplicate',detail:'Another process already created this reply.'};
      try {
        result=await deliverMessage({userId,channel:latestCh,messageId:inserted[0].id,senderId:thread.sender_id,body:generated});
        await query('UPDATE rp_threads SET last_error=NULL WHERE id=$1',[threadId]);
        await audit(userId,'ai_reply',`${thread.platform}: ${result.status}`);
      } catch(error) {
        const detail=String(error.message||error).slice(0,240);
        await query('UPDATE rp_messages SET status=$2,error=$3 WHERE id=$1',[inserted[0].id,'failed',detail]);
        await query('UPDATE rp_threads SET last_error=$2 WHERE id=$1',[threadId,detail]);
        await audit(userId,'reply_failed',detail,'error');
        return {status:'failed',detail};
      }
      if(result.status!=='sent'&&result.status!=='queued') break;
      // If a new message arrived during inference, answer the most recent request in another pass.
      const latest=(await query(`SELECT id FROM rp_messages WHERE user_id=$1 AND thread_id=$2 AND direction='incoming' ORDER BY created_at DESC,id DESC LIMIT 1`,[userId,threadId]))[0];
      if(latest?.id===last.id) break;
    }
    return result;
  } finally {
    await query('UPDATE rp_threads SET locked_until=NULL WHERE id=$1 AND user_id=$2',[threadId,userId]).catch(()=>{});
  }
}
export async function ingestMessage(userId, incoming) {
  const {platform,senderId,displayName,text,externalId}=incoming;
  if(!['whatsapp','instagram'].includes(platform) || !senderId || !text || !externalId) throw new Error('Invalid inbound message.');
  const inboundChannel=await loadChannel(userId,platform);
  if(!inboundChannel) throw Object.assign(new Error('Channel not connected.'),{status:409});
  await requireChannelFeature(userId,platform,inboundChannel.mode);
  const found=await query(`INSERT INTO rp_threads(user_id,platform,sender_id,display_name)
    VALUES ($1,$2,$3,$4) ON CONFLICT (user_id,platform,sender_id)
    DO UPDATE SET display_name=CASE WHEN EXCLUDED.display_name NOT IN ('Unknown','Instagram user') THEN EXCLUDED.display_name ELSE rp_threads.display_name END,last_activity=now()
    RETURNING *`,[userId,platform,String(senderId).slice(0,200),String(displayName||'Unknown').slice(0,100)]);
  const thread=found[0];
  const rows=await query(`INSERT INTO rp_messages(user_id,thread_id,platform,direction,source,body,status,external_id)
    VALUES ($1,$2,$3,'incoming','user',$4,'received',$5) ON CONFLICT DO NOTHING RETURNING id`,[userId,thread.id,platform,String(text).slice(0,3500),String(externalId).slice(0,220)]);
  if(!rows.length) return {status:'duplicate',detail:'Message was already processed.',threadId:thread.id};
  await audit(userId,'inbound',`${platform} message received`);
  const result=await processThread(userId,thread.id);
  if(result.status==='blocked') await audit(userId,'reply_blocked',result.text||result.detail);
  return {...result,threadId:thread.id};
}
export async function manualReply(userId,threadId,text) {
  await requireFeature(userId,'manual_replies');
  const thread=(await query('SELECT * FROM rp_threads WHERE user_id=$1 AND id=$2',[userId,threadId]))[0];
  if(!thread) throw Object.assign(new Error('Conversation not found.'),{status:404});
  const ch=await loadChannel(userId,thread.platform);
  if(!ch?.enabled) throw new Error('Connect and enable this channel before sending messages.');
  await requireChannelFeature(userId,thread.platform,ch.mode);
  const result=await query(`INSERT INTO rp_messages(user_id,thread_id,platform,direction,source,body,status) VALUES ($1,$2,$3,'outgoing','manual',$4,'queued') RETURNING id`,[userId,threadId,thread.platform,text.slice(0,1000)]);
  try {
    const delivered=await deliverMessage({userId,channel:ch,messageId:result[0].id,senderId:thread.sender_id,body:text,source:'manual'});
    await query('UPDATE rp_threads SET handoff=true,last_activity=now() WHERE id=$1',[threadId]);
    await audit(userId,'manual_reply',`${thread.platform}: ${delivered.status}`);
    return delivered;
  } catch(error) {await query('UPDATE rp_messages SET status=$2,error=$3 WHERE id=$1',[result[0].id,'failed',String(error.message||error).slice(0,240)]);await audit(userId,'manual_failed',error.message,'error');throw error;}
}
