import { query } from './db.js';

// Every feature is checked in the API, not just hidden by the browser UI.
export const FEATURE_DEFINITIONS = Object.freeze([
  {key:'registrations',label:'New user registrations',category:'Platform',description:'Allow visitors to create ReplyPilot accounts.'},
  {key:'ai_auto_reply',label:'AI automatic replies',category:'AI & messaging',description:'Platform-wide emergency stop for new AI-generated replies.'},
  {key:'ai_playground',label:'Cloudflare AI playground',category:'AI & messaging',description:'Allow users to test their configured Cloudflare models.'},
  {key:'ai_coaching',label:'Teach your assistant',category:'AI & messaging',description:'Allow users to save, preview, enable and delete assistant teaching notes.'},
  {key:'manual_replies',label:'Manual message sending',category:'AI & messaging',description:'Allow users to send messages manually from the unified inbox.'},
  {key:'daily_insights',label:'Daily conversation insights',category:'AI & messaging',description:'Enable opt-in daily Cloudflare summaries, review and knowledge-gap suggestions.'},
  {key:'contact_memory',label:'Contact conversation memory',category:'AI & messaging',description:'Use previous daily contact notes when generating follow-up replies.'},
  {key:'whatsapp',label:'WhatsApp channel',category:'Channels',description:'Master switch for WhatsApp messaging and connection activity.'},
  {key:'instagram',label:'Instagram channel',category:'Channels',description:'Master switch for Instagram messaging and connection activity.'},
  {key:'whatsapp_personal',label:'WhatsApp · Personal / QR',category:'Connection methods',description:'Unofficial linked-device companion for personal WhatsApp accounts.'},
  {key:'whatsapp_official',label:'WhatsApp · Official API',category:'Connection methods',description:'Optional WhatsApp Business Platform integration.'},
  {key:'instagram_personal',label:'Instagram · Personal / Login',category:'Connection methods',description:'Unofficial local Instagram companion for personal accounts.'},
  {key:'instagram_official',label:'Instagram · Official API',category:'Connection methods',description:'Optional Instagram Messaging API integration.'}
]);
export const FEATURE_KEYS = new Set(FEATURE_DEFINITIONS.map(feature=>feature.key));

export function channelFlagKeys(platform,mode){
  if(!['whatsapp','instagram'].includes(platform) || !['companion','official'].includes(mode)) return [];
  return [platform,`${platform}_${mode==='companion'?'personal':'official'}`];
}
export function featureIsOn(map,key){
  const item=map?.[key];
  return Boolean(item && item.globalEnabled===true && item.userEnabled!==false);
}
export function channelAvailability(map,platform,mode){
  const keys=channelFlagKeys(platform,mode);
  if(!keys.length) return {ok:false,code:'invalid_method',text:'Unknown channel or connection method.'};
  for(const key of keys) if(!featureIsOn(map,key)) return {ok:false,code:'feature_disabled',text:`${FEATURE_DEFINITIONS.find(flag=>flag.key===key)?.label||key} is disabled by the platform administrator.`,flag:key};
  return {ok:true,code:'ready',text:'Channel and connection method enabled.'};
}
export async function featuresForUser(userId){
  const rows=await query(`SELECT f.key,f.enabled AS global_enabled,o.enabled AS user_enabled
    FROM rp_feature_flags f LEFT JOIN rp_feature_overrides o ON o.flag_key=f.key AND o.user_id=$1 ORDER BY f.key`,[userId]);
  const map={};
  for(const row of rows) map[row.key]={globalEnabled:row.global_enabled===true,userEnabled:row.user_enabled==null?null:row.user_enabled===true,enabled:row.global_enabled===true && row.user_enabled!==false};
  return map;
}
export async function requireFeature(userId,key){
  if(!FEATURE_KEYS.has(key)) throw Object.assign(new Error('Unknown feature.'),{status:400});
  const map=await featuresForUser(userId);
  if(!featureIsOn(map,key)) throw Object.assign(new Error(`${FEATURE_DEFINITIONS.find(f=>f.key===key)?.label||key} is disabled by the platform administrator.`),{status:403,code:'feature_disabled'});
  return map;
}
export async function requireChannelFeature(userId,platform,mode){
  const map=await featuresForUser(userId);
  const availability=channelAvailability(map,platform,mode);
  if(!availability.ok) throw Object.assign(new Error(availability.text),{status:403,code:availability.code});
  return map;
}
export async function canRegister(){
  const rows=await query('SELECT enabled FROM rp_feature_flags WHERE key=$1',['registrations']);
  return rows[0]?.enabled===true;
}
