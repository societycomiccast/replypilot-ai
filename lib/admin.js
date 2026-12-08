import { query } from './db.js';
import { FEATURE_DEFINITIONS, FEATURE_KEYS } from './features.js';
import { GLOBAL_ADMIN_EMAIL } from './global-admin.js';

const val=(x,max=200)=>typeof x==='string'?x.trim().slice(0,max):'';
const pageNumber=(x)=>Math.max(1,Math.min(100000,Number.parseInt(x,10)||1));
const safeLimit=(x)=>Math.max(1,Math.min(100,Number.parseInt(x,10)||25));
const validUserId=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||'');
export function requireAdmin(user){
  if(!user || user.role!=='admin' || user.status!=='active' || user.email!==GLOBAL_ADMIN_EMAIL || user.admin_verified!==true) throw Object.assign(new Error('Administrator access required.'),{status:403});
  return user;
}
export async function adminAudit(actorId,action,detail='',targetId=null){
  // Administrative mutations must not silently appear successful without an audit trail.
  await query(`INSERT INTO rp_admin_audit(actor_user_id,target_user_id,action,detail) VALUES ($1,$2,$3,$4)`,
    [actorId,targetId,action,val(detail,500)]);
}
export async function adminSummary(){
  const [users,messages,channels,events,recent]=await Promise.all([
    query(`SELECT count(*)::int AS total,count(*) FILTER (WHERE status='active')::int AS active,
      count(*) FILTER (WHERE status='suspended')::int AS suspended,
      count(*) FILTER (WHERE created_at >= now()-interval '7 days')::int AS new_7d,
      count(*) FILTER (WHERE last_seen_at >= now()-interval '7 days')::int AS seen_7d
      FROM rp_users`),
    query(`SELECT count(*) FILTER (WHERE direction='incoming')::int AS incoming,
      count(*) FILTER (WHERE source='ai' AND status='sent')::int AS ai_sent,
      count(*) FILTER (WHERE source='ai' AND status='queued')::int AS queued,
      count(*) FILTER (WHERE status='failed')::int AS failed,
      count(*) FILTER (WHERE created_at>=now()-interval '24 hours' AND direction='incoming')::int AS incoming_24h,
      count(*) FILTER (WHERE created_at>=now()-interval '24 hours' AND source='ai' AND status='sent')::int AS sent_24h
      FROM rp_messages`),
    query(`SELECT platform,mode,count(*)::int AS total,count(*) FILTER (WHERE enabled) ::int AS enabled,
      count(*) FILTER (WHERE last_seen_at >= now()-interval '30 minutes')::int AS recently_seen
      FROM rp_channels GROUP BY platform,mode ORDER BY platform,mode`),
    query(`SELECT count(*)::int AS errors_24h FROM rp_events WHERE severity='error' AND created_at>=now()-interval '24 hours'`),
    query(`SELECT e.event,e.severity,e.detail,e.created_at,u.email FROM rp_events e
      JOIN rp_users u ON u.id=e.user_id ORDER BY e.id DESC LIMIT 8`)
  ]);
  return {users:users[0]||{},messages:messages[0]||{},channels,events:events[0]||{},recent};
}
export async function adminUsers({q='',status='',page=1,limit=25}={}){
  page=pageNumber(page);limit=safeLimit(limit);
  q=val(q,100); status=['active','suspended'].includes(status)?status:'';
  const filter=`WHERE ($1='' OR u.name ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%') AND ($2='' OR u.status=$2)`;
  const [count,users]=await Promise.all([
    query(`SELECT count(*)::int AS total FROM rp_users u ${filter}`,[q,status]),
    query(`SELECT u.id,u.name,u.email,u.role,u.status,u.created_at,u.last_login_at,u.last_seen_at,
      (SELECT count(*)::int FROM rp_threads t WHERE t.user_id=u.id) AS conversations,
      (SELECT count(*)::int FROM rp_messages m WHERE m.user_id=u.id AND m.direction='incoming') AS incoming,
      (SELECT count(*)::int FROM rp_messages m WHERE m.user_id=u.id AND m.source='ai' AND m.status='sent') AS ai_sent,
      EXISTS(SELECT 1 FROM rp_cloudflare c WHERE c.user_id=u.id) AS cloudflare_configured,
      (SELECT count(*)::int FROM rp_channels c WHERE c.user_id=u.id AND c.enabled) AS channels_enabled
      FROM rp_users u ${filter} ORDER BY u.created_at DESC,u.id DESC LIMIT $3 OFFSET $4`,[q,status,limit,(page-1)*limit])
  ]);
  return {users,total:count[0]?.total||0,page,limit};
}
export async function adminUser(id){
  if(!validUserId(id))throw Object.assign(new Error('Invalid user ID.'),{status:400});
  const users=await query(`SELECT id,name,email,role,status,created_at,last_login_at,last_seen_at FROM rp_users WHERE id=$1`,[id]);
  if(!users[0]) throw Object.assign(new Error('User not found.'),{status:404});
  const [channels,stats,overrides,events]=await Promise.all([
    query(`SELECT platform,mode,enabled,last_seen_at FROM rp_channels WHERE user_id=$1 ORDER BY platform`,[id]),
    query(`SELECT count(*) FILTER (WHERE direction='incoming')::int AS incoming,
      count(*) FILTER (WHERE source='ai' AND status='sent')::int AS ai_sent,
      count(*) FILTER (WHERE status='failed')::int AS failed FROM rp_messages WHERE user_id=$1`,[id]),
    query(`SELECT flag_key,enabled FROM rp_feature_overrides WHERE user_id=$1`,[id]),
    query(`SELECT event,severity,detail,created_at FROM rp_events WHERE user_id=$1 ORDER BY id DESC LIMIT 12`,[id])
  ]);
  return {user:users[0],channels,stats:stats[0]||{},overrides:Object.fromEntries(overrides.map(r=>[r.flag_key,r.enabled])),events};
}
export async function adminFlags(){
  const rows=await query('SELECT key,enabled,updated_at FROM rp_feature_flags ORDER BY key');
  const stored=new Map(rows.map(row=>[row.key,row]));
  return FEATURE_DEFINITIONS.map(def=>({...def,enabled:stored.get(def.key)?.enabled===true,updatedAt:stored.get(def.key)?.updated_at||null}));
}
export async function setGlobalFlag(actor,key,enabled,reason){
  requireAdmin(actor);
  if(!FEATURE_KEYS.has(key)||typeof enabled!=='boolean') throw Object.assign(new Error('Choose a valid feature and ON/OFF value.'),{status:400});
  reason=val(reason,300);
  if(reason.length<5)throw Object.assign(new Error('Enter a reason (at least 5 characters) for this change.'),{status:400});
  const old=await query('SELECT enabled FROM rp_feature_flags WHERE key=$1',[key]);
  if(!old[0])throw Object.assign(new Error('Feature not found.'),{status:404});
  if(old[0].enabled===enabled)return {changed:false,enabled};
  await query('UPDATE rp_feature_flags SET enabled=$2,updated_at=now(),updated_by=$3 WHERE key=$1',[key,enabled,actor.id]);
  await adminAudit(actor.id,'feature_flag_changed',`${key}: ${old[0].enabled?'ON':'OFF'} -> ${enabled?'ON':'OFF'}; reason: ${reason}`);
  return {changed:true,enabled};
}
export async function setUserFlag(actor,userId,key,enabled,reason){
  requireAdmin(actor);
  if(!validUserId(userId))throw Object.assign(new Error('Invalid user ID.'),{status:400});
  if(key==='registrations')throw Object.assign(new Error('Registration availability is a global-only flag.'),{status:400});
  if(!FEATURE_KEYS.has(key) || (enabled!==null && typeof enabled!=='boolean'))throw Object.assign(new Error('Choose a valid feature override.'),{status:400});
  reason=val(reason,300);
  if(reason.length<5)throw Object.assign(new Error('Enter a reason (at least 5 characters).'),{status:400});
  const target=await query('SELECT id FROM rp_users WHERE id=$1',[userId]);
  if(!target.length)throw Object.assign(new Error('User not found.'),{status:404});
  if(enabled===null) await query('DELETE FROM rp_feature_overrides WHERE user_id=$1 AND flag_key=$2',[userId,key]);
  else await query(`INSERT INTO rp_feature_overrides(user_id,flag_key,enabled,updated_by)
      VALUES ($1,$2,$3,$4) ON CONFLICT (user_id,flag_key) DO UPDATE
      SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=now()`,[userId,key,enabled,actor.id]);
  await adminAudit(actor.id,'user_feature_override',`${key}: ${enabled===null?'inherit global':enabled?'allow when global ON':'OFF'}; reason: ${reason}`,userId);
  return {enabled};
}
export async function setUserStatus(actor,userId,status,reason){
  requireAdmin(actor);
  if(!validUserId(userId))throw Object.assign(new Error('Invalid user ID.'),{status:400});
  if(!['active','suspended'].includes(status))throw Object.assign(new Error('Invalid account status.'),{status:400});
  if(actor.id===userId)throw Object.assign(new Error('You cannot change your own account status.'),{status:403});
  reason=val(reason,300);
  if(reason.length<5)throw Object.assign(new Error('Enter a reason (at least 5 characters).'),{status:400});
  const old=await query('SELECT id,status FROM rp_users WHERE id=$1',[userId]);
  if(!old.length)throw Object.assign(new Error('User not found.'),{status:404});
  if(old[0].status===status)return {changed:false,status};
  // Last administrator cannot be disabled from this portal.
  if(status==='suspended') {
    const check=await query(`SELECT role FROM rp_users WHERE id=$1`,[userId]);
    if(check[0]?.role==='admin')throw Object.assign(new Error('Admin accounts cannot be suspended in this portal.'),{status:403});
  }
  await query('UPDATE rp_users SET status=$2,updated_at=now() WHERE id=$1',[userId,status]);
  if(status==='suspended'){
    await query('DELETE FROM rp_sessions WHERE user_id=$1',[userId]);
    await query('UPDATE rp_channels SET enabled=false,updated_at=now() WHERE user_id=$1',[userId]);
  }
  await adminAudit(actor.id,'user_status_changed',`${old[0].status} -> ${status}; reason: ${reason}`,userId);
  return {changed:true,status};
}
export async function adminActivity({q='',userId='',severity='',source='users',page=1,limit=40}={}){
  page=pageNumber(page);limit=safeLimit(limit);q=val(q,100);userId=val(userId,80);
  if(userId&&!validUserId(userId))throw Object.assign(new Error('Invalid user ID filter.'),{status:400});
  severity=['info','warn','error'].includes(severity)?severity:'';
  if(source==='admins'){
    const filter=`WHERE ($1='' OR a.action ILIKE '%'||$1||'%' OR a.detail ILIKE '%'||$1||'%')
      AND ($2='' OR a.actor_user_id::text=$2 OR a.target_user_id::text=$2)`;
    const [total,rows]=await Promise.all([
      query(`SELECT count(*)::int AS total FROM rp_admin_audit a ${filter}`,[q,userId]),
      query(`SELECT a.id,a.action AS event,a.detail,'admin' AS severity,a.created_at,
        actor.email AS actor_email,target.email AS target_email FROM rp_admin_audit a
        LEFT JOIN rp_users actor ON actor.id=a.actor_user_id LEFT JOIN rp_users target ON target.id=a.target_user_id
        ${filter} ORDER BY a.id DESC LIMIT $3 OFFSET $4`,[q,userId,limit,(page-1)*limit])
    ]);
    return {events:rows,total:total[0]?.total||0,page,limit,source};
  }
  const filter=`WHERE ($1='' OR e.event ILIKE '%'||$1||'%' OR e.detail ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%')
    AND ($2='' OR e.user_id::text=$2) AND ($3='' OR e.severity=$3)`;
  const [total,rows]=await Promise.all([
    query(`SELECT count(*)::int AS total FROM rp_events e JOIN rp_users u ON u.id=e.user_id ${filter}`,[q,userId,severity]),
    query(`SELECT e.id,e.event,e.detail,e.severity,e.created_at,u.email AS actor_email
      FROM rp_events e JOIN rp_users u ON u.id=e.user_id ${filter} ORDER BY e.id DESC LIMIT $4 OFFSET $5`,
      [q,userId,severity,limit,(page-1)*limit])
  ]);
  return {events:rows,total:total[0]?.total||0,page,limit,source:'users'};
}
