import { createHmac, timingSafeEqual } from 'node:crypto';
import { decrypt } from './crypto.js';
import { query } from './db.js';

export function verifyMetaSignature(raw, signature, secret) {
  if(!secret||!/^sha256=[0-9a-f]{64}$/i.test(signature||'')) return false;
  const expected='sha256='+createHmac('sha256',secret).update(raw).digest('hex');
  return timingSafeEqual(Buffer.from(expected),Buffer.from(signature));
}
export function parseMetaMessages(body, platform, providerId) {
  const result=[];
  if(platform==='whatsapp') {
    if(body?.object!=='whatsapp_business_account') return result;
    for(const entry of body.entry||[]) for(const change of entry.changes||[]) {
      const value=change.value||{};
      if(String(value.metadata?.phone_number_id||'')!==String(providerId)) continue;
      for(const msg of value.messages||[]) {
        if(msg.type!=='text'||!msg.text?.body||!msg.from) continue;
        const name=(value.contacts||[]).find(c=>c.wa_id===msg.from)?.profile?.name || msg.from;
        result.push({platform:'whatsapp',senderId:String(msg.from),displayName:String(name),text:String(msg.text.body),externalId:String(msg.id||'')});
      }
    }
  } else if(platform==='instagram') {
    if(body?.object!=='instagram') return result;
    for(const entry of body.entry||[]) {
      if(String(entry.id||'')!==String(providerId)) continue;
      for(const msg of entry.messaging||[]) {
        const item=msg.message;
        if(!msg.sender?.id || !item?.text || item.is_echo || !item.mid) continue;
        result.push({platform:'instagram',senderId:String(msg.sender.id),displayName:'Instagram user',text:String(item.text),externalId:String(item.mid)});
      }
    }
  }
  return result;
}
export async function sendOfficial(channel, senderId, body, fetcher=fetch) {
  const accessToken=decrypt(channel.token_cipher);
  const id=channel.provider_id;
  if(!/^\d{5,30}$/.test(String(id||''))) throw new Error('Provider account/phone number ID is missing or invalid.');
  const apiVersion='v27.0';
  const url=channel.platform==='whatsapp'
    ?`https://graph.facebook.com/${apiVersion}/${id}/messages`
    :`https://graph.instagram.com/${apiVersion}/${id}/messages`;
  const payload=channel.platform==='whatsapp'
    ?{messaging_product:'whatsapp',to:senderId,type:'text',text:{body:body.slice(0,3000)}}
    :{recipient:{id:senderId},message:{text:body.slice(0,1000)}};
  const response=await fetcher(url,{method:'POST',headers:{Authorization:`Bearer ${accessToken}`,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok || data.error) throw new Error(`Meta delivery failed: ${(data.error?.message||`HTTP ${response.status}`).slice(0,210)}`);
  const externalId=data?.messages?.[0]?.id||data?.message_id||data?.recipient_id||'';
  return String(externalId);
}
export async function loadChannel(userId,platform) {
  return (await query('SELECT * FROM rp_channels WHERE user_id=$1 AND platform=$2',[userId,platform]))[0] || null;
}
