/* ReplyPilot Administration — API-backed; never grant roles in browser code. */
const $=(q,ctx=document)=>ctx.querySelector(q);
const $$=(q,ctx=document)=>[...ctx.querySelectorAll(q)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>new Intl.NumberFormat('en-IN').format(Number(n)||0);
const date=v=>{if(!v)return 'Never';const d=new Date(v);return isNaN(d.getTime())?'—':d.toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});};
const initials=n=>String(n||'U').trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
const state={user:null,summary:null,flags:[],users:[],usersPage:1,usersTotal:0,usersLimit:25,usersSearch:'',usersStatus:'',audit:[],auditSource:'users',auditPage:1,auditTotal:0,auditLimit:40,auditSearch:'',auditSeverity:'',userDetails:null,page:'overview',modalAction:null,health:null};
const names={overview:'Overview',users:'Users & accounts',features:'Feature flags',activity:'Audit activity',system:'System health'};
let toastTimeout=null,searchTimeout=null;
function toast(msg,error=false){const el=$('#toast');el.textContent=msg;el.className='toast show'+(error?' error':'');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.className='toast',4800);}
async function api(op,{method='GET',params={},body}={}){
  const url=new URL('/api',location.origin);url.searchParams.set('op',op);
  for(const [key,value] of Object.entries(params))if(value!==undefined&&value!==null&&String(value)!=='')url.searchParams.set(key,String(value));
  const res=await fetch(url,{method,credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  const data=await res.json().catch(()=>({error:'Invalid server response.'}));
  if(!res.ok||data.ok===false)throw Object.assign(new Error(data.error||`HTTP ${res.status}`),{status:res.status});
  return data;
}
function deny(message,title){$('#loading').hidden=true;$('#admin-login').hidden=true;$('#console').hidden=true;$('#denied').hidden=false;$('#denied-title').textContent=title||'Administrator access required';$('#denied-detail').textContent=message;}
function showGlobalAdminLogin(message=''){
  $('#loading').hidden=true;$('#console').hidden=true;$('#denied').hidden=true;$('#admin-login').hidden=false;
  $('#global-admin-error').hidden=!message;
  $('#global-admin-error').textContent=message;
  $('#global-admin-password').value='';
  api('admin-config').then(config=>{
    $('#global-admin-help').textContent=config.passwordConfigured
      ? 'Global Admin password is configured on the server. Enter it to continue.'
      : 'Setup required: add GLOBAL_ADMIN_PASSWORD (16+ characters) in Netlify environment variables, then redeploy.';
  }).catch(()=>{});
}
async function start(){
  try{
    const response=await api('admin-summary');
    const data=await api('bootstrap');
    if(data.user?.email!=='ninadxbuilds@gmail.com' || data.user?.adminVerified!==true) {showGlobalAdminLogin();return;}
    state.user=data.user;
    $('#admin-avatar').textContent=initials(state.user.name||'Admin');
    state.summary=response.data;
    $('#loading').hidden=true;$('#admin-login').hidden=true;$('#denied').hidden=true;$('#console').hidden=false;
    renderOverview();
    navigate('overview',true);
  }catch(error){
    if(error.status===401 || error.status===403) showGlobalAdminLogin();
    else deny(error.message||'Could not load Admin Console. Check Netlify function logs.','Setup or database error');
  }
}
function navigate(page,initial=false){
  if(!names[page])return;
  state.page=page;
  $$('.page').forEach(node=>node.classList.toggle('active',node.id==='panel-'+page));
  $$('[data-page]').forEach(node=>{node.classList.toggle('active',node.dataset.page===page);if(node.dataset.page===page)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');});
  $('#page-name').textContent=names[page];
  $('#side').classList.remove('open');
  if(!initial){if(page==='overview')loadSummary();if(page==='users')loadUsers();if(page==='features')loadFlags();if(page==='activity')loadActivity();if(page==='system')loadSystem();}
  if(!initial && window.innerWidth<870)window.scrollTo({top:0,behavior:'instant'});
}
async function reloadCurrent(){if(state.page==='overview')await loadSummary();if(state.page==='users')await loadUsers();if(state.page==='features')await loadFlags();if(state.page==='activity')await loadActivity();if(state.page==='system')await loadSystem();}
async function loadSummary(){try{state.summary=(await api('admin-summary')).data;renderOverview();}catch(error){toast(error.message,true);}}
function renderOverview(){
  const s=state.summary;if(!s)return;
  $('#stat-total').textContent=fmt(s.users.total);$('#stat-active').textContent=fmt(s.users.seen_7d);$('#stat-suspended').textContent=fmt(s.users.suspended);$('#stat-new').textContent=fmt(s.users.new_7d);
  $('#stat-replies').textContent=fmt(s.messages.ai_sent);$('#stat-today').textContent=fmt(s.messages.sent_24h);$('#stat-errors').textContent=fmt(s.events.errors_24h);$('#stat-queued').textContent=fmt(s.messages.queued);
  $('#nav-users').textContent=fmt(s.users.total);$('#overview-updated').textContent='Updated '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  const channels=['whatsapp','instagram'];
  $('#channels-overview').innerHTML=channels.map(platform=>{
    const rows=(s.channels||[]).filter(r=>r.platform===platform);const total=rows.reduce((n,r)=>n+Number(r.enabled||0),0);
    const personal=rows.find(r=>r.mode==='companion'),official=rows.find(r=>r.mode==='official');
    return `<div class="channel-item"><span class="channel-ico ${platform==='instagram'?'ig':''}">${platform==='whatsapp'?'WA':'IG'}</span><div class="channel-copy"><strong>${platform==='whatsapp'?'WhatsApp':'Instagram'}</strong><span>Personal ${fmt(personal?.total||0)} · Official ${fmt(official?.total||0)} · Recently seen ${fmt(rows.reduce((n,r)=>n+Number(r.recently_seen||0),0))}</span></div><span class="count-chip">${fmt(total)} enabled</span></div>`;
  }).join('');
  $('#recent-events').innerHTML=(s.recent||[]).length?(s.recent||[]).slice(0,6).map(e=>`<div class="recent-item"><span class="event-dot ${e.severity==='error'?'error':''}">${e.severity==='error'?'!':'✓'}</span><div><strong>${esc(String(e.event||'Event').replace(/_/g,' '))}</strong><small>${esc(e.email||'')} · ${esc(String(e.detail||'').slice(0,130))}</small></div><time>${esc(date(e.created_at))}</time></div>`).join(''):'<div class="empty">No recorded activity yet.</div>';
}
async function loadUsers(){
  $('#users-rows').innerHTML='<tr><td colspan="6" class="empty">Loading user accounts…</td></tr>';
  try{const result=await api('admin-users',{params:{q:state.usersSearch,status:state.usersStatus,page:state.usersPage,limit:state.usersLimit}});state.users=result.users;state.usersTotal=result.total;state.usersPage=result.page;renderUsers();}
  catch(e){$('#users-rows').innerHTML=`<tr><td colspan="6" class="empty">${esc(e.message)}</td></tr>`;toast(e.message,true);}
}
function renderUsers(){
  $('#users-count').textContent=fmt(state.usersTotal)+' users';
  $('#users-rows').innerHTML=state.users.length?state.users.map(u=>`<tr><td><div class="user-cell"><div class="user-avatar">${esc(initials(u.name))}</div><div><strong>${esc(u.name)}${u.role==='admin'?'<span class="role-tag">ADMIN</span>':''}</strong><small>${esc(u.email)}</small></div></div></td><td><span class="badge ${u.status==='active'?'on':'off'}"><i class="tiny-dot"></i>${esc(u.status)}</span></td><td><span class="badge neutral">${fmt(u.channels_enabled)} connected</span></td><td>${fmt(u.ai_sent)}</td><td>${esc(date(u.last_seen_at))}</td><td><button class="table-action" data-open-user="${esc(u.id)}" type="button">Manage →</button></td></tr>`).join(''):'<tr><td colspan="6" class="empty">No matching users found.</td></tr>';
  const first=state.usersTotal?(state.usersPage-1)*state.usersLimit+1:0;const last=Math.min(state.usersTotal,state.usersPage*state.usersLimit);
  $('#users-range').textContent=`Showing ${fmt(first)}–${fmt(last)} of ${fmt(state.usersTotal)}`;
  $('[data-page-dir="users-prev"]').disabled=state.usersPage<=1;
  $('[data-page-dir="users-next"]').disabled=last>=state.usersTotal;
}
async function loadFlags(){try{state.flags=(await api('admin-flags')).flags;renderFlags();}catch(e){toast(e.message,true);$('#flags-groups').innerHTML=`<div class="empty">${esc(e.message)}</div>`;}}
function renderFlags(){
  const groups=[...new Set(state.flags.map(f=>f.category))];
  $('#flags-groups').innerHTML=groups.map(category=>{const list=state.flags.filter(f=>f.category===category);return `<div class="flag-group"><div class="flag-group-head"><h3>${esc(category)}</h3><small>${list.length} capabilities</small></div>${list.map(flag=>`<div class="flag-row"><div class="flag-copy"><b>${esc(flag.label)}</b><small>${esc(flag.description)}</small><div class="flag-meta">${flag.enabled?'● Enabled':'● Disabled by admin'}</div></div><button type="button" class="toggle ${flag.enabled?'on':''}" data-toggle-flag="${esc(flag.key)}" aria-pressed="${Boolean(flag.enabled)}" title="${flag.enabled?'Disable':'Enable'} ${esc(flag.label)}" aria-label="Toggle ${esc(flag.label)}"></button></div>`).join('')}</div>`;}).join('');
}
async function loadActivity(){
  $('#audit-items').innerHTML='<div class="empty">Loading audit events…</div>';
  try{const response=await api('admin-activity',{params:{source:state.auditSource,q:state.auditSearch,severity:state.auditSource==='users'?state.auditSeverity:'',page:state.auditPage,limit:state.auditLimit}});state.audit=response.events;state.auditTotal=response.total;renderActivity();}
  catch(error){toast(error.message,true);$('#audit-items').innerHTML=`<div class="empty">${esc(error.message)}</div>`;}
}
function renderActivity(){
  $('#audit-items').innerHTML=state.audit.length?state.audit.map(e=>{const admin=state.auditSource==='admins';return `<div class="audit-entry"><span class="audit-symbol ${e.severity==='error'?'error':''} ${e.severity==='warn'?'warn':''}">${admin?'✦':e.severity==='error'?'!':'✓'}</span><div class="audit-copy"><b>${esc(String(e.event||'Event').replace(/_/g,' '))}</b><p><span class="audit-email">${esc(e.actor_email||'Unknown')}</span>${e.target_email?' → '+esc(e.target_email):''} · ${esc(e.detail||'No details')}</p></div><time>${esc(date(e.created_at))}</time></div>`;}).join(''):'<div class="empty">No events match these filters.</div>';
  const first=state.auditTotal?(state.auditPage-1)*state.auditLimit+1:0,last=Math.min(state.auditTotal,state.auditPage*state.auditLimit);
  $('#audit-range').textContent=`Showing ${fmt(first)}–${fmt(last)} of ${fmt(state.auditTotal)} events`;
  $('[data-page-dir="audit-prev"]').disabled=state.auditPage<=1;$('[data-page-dir="audit-next"]').disabled=last>=state.auditTotal;
  $('#audit-severity').disabled=state.auditSource==='admins';
}
async function loadSystem(){
  try{const [health,result,flags]=await Promise.all([api('health'),api('admin-summary'),api('admin-flags')]);state.summary=result.data;state.health=health;state.flags=flags.flags;renderSystem();}
  catch(e){toast(e.message,true);}
}
function systemRow(title,detail,good=true){return `<div class="check"><span class="check-indicator ${good?'green':'yellow'}">${good?'✓':'!'}</span><span><strong>${esc(title)}</strong><small>${esc(detail)}</small></span></div>`;}
function renderSystem(){
  const h=state.health,s=state.summary;if(!h||!s)return;
  $('#system-config').innerHTML=systemRow('Database / Neon',h.configured?.database?'Connection string configured':'DATABASE_URL missing',Boolean(h.configured?.database))+
    systemRow('Credential encryption',h.configured?.encryption?'Encryption key format is valid':'ENCRYPTION_KEY missing or invalid',Boolean(h.configured?.encryption))+
    systemRow('Deployment version',`Backend reports ReplyPilot ${h.version||'unknown'}`,true);
  const mapped=new Map(state.flags.map(f=>[f.key,f.enabled]));
  $('#system-messaging').innerHTML=systemRow('AI auto-reply',mapped.get('ai_auto_reply')?'Allowed platform-wide':'Paused by admin',Boolean(mapped.get('ai_auto_reply')))+
    systemRow('WhatsApp',mapped.get('whatsapp')?'Enabled globally':'Disabled globally',Boolean(mapped.get('whatsapp')))+
    systemRow('Instagram',mapped.get('instagram')?'Enabled globally':'Disabled globally',Boolean(mapped.get('instagram')))+
    systemRow('Queued AI replies',`${fmt(s.messages.queued)} await delivery confirmation`,Number(s.messages.queued)===0)+
    systemRow('Message delivery failures',`${fmt(s.messages.failed)} recorded all-time`,Number(s.messages.failed)===0);
}
async function openUser(id){
  $('#drawer-overlay').hidden=false;$('#user-drawer').hidden=false;$('#drawer-content').innerHTML='<div class="empty">Loading account…</div>';
  try{const response=await api('admin-user',{params:{id}});state.userDetails=response;renderUserDrawer();}
  catch(e){$('#drawer-content').innerHTML=`<div class="empty">${esc(e.message)}</div>`;toast(e.message,true);}
}
function closeUser(){$('#drawer-overlay').hidden=true;$('#user-drawer').hidden=true;state.userDetails=null;}
function renderUserDrawer(){
  const d=state.userDetails;if(!d)return;const u=d.user;
  $('#drawer-name').textContent=u.name;$('#drawer-email').textContent=u.email;
  const channelHtml=d.channels.length?d.channels.map(ch=>`<div class="kv"><span>${ch.platform==='whatsapp'?'WhatsApp':'Instagram'} · ${ch.mode==='companion'?'Personal':'Official'}</span><b>${ch.enabled?'● Enabled':'○ Disabled'} · ${ch.last_seen_at?'Seen '+esc(date(ch.last_seen_at)):'Not yet seen'}</b></div>`).join(''):'<div class="muted">No messaging channel configured yet.</div>';
  const overrides=state.flags.length?state.flags.filter(flag=>flag.key!=='registrations'):[];
  const overrideRows=overrides.map(flag=>{const value=Object.prototype.hasOwnProperty.call(d.overrides,flag.key)?d.overrides[flag.key]:null;return `<div class="override-row"><div><b>${esc(flag.label)}</b><small>Global: ${flag.enabled?'ON':'OFF'}${!flag.enabled?' · Cannot override platform OFF':''}</small></div><div class="override-controls"><select class="override-select" aria-label="Override ${esc(flag.label)}" data-override-select="${esc(flag.key)}"><option value="default" ${value===null?'selected':''}>Use global</option><option value="allow" ${value===true?'selected':''}>Allow</option><option value="deny" ${value===false?'selected':''}>Disable</option></select><button class="override-save" type="button" data-override-save="${esc(flag.key)}">Save</button></div></div>`;}).join('');
  $('#drawer-content').innerHTML=`<section class="drawer-section"><div class="drawer-section-head"><h3>Account access</h3><span class="badge ${u.status==='active'?'on':'off'}">${esc(u.status)}</span></div><div class="drawer-section-body"><div class="kv"><span>Role</span><b>${esc(u.role)}</b></div><div class="kv"><span>Joined</span><b>${esc(date(u.created_at))}</b></div><div class="kv"><span>Last login</span><b>${esc(date(u.last_login_at))}</b></div><div class="kv"><span>Last seen</span><b>${esc(date(u.last_seen_at))}</b></div><div class="drawer-action">${u.role==='admin'?'<p class="muted">Admin accounts cannot be suspended here.</p>':`<button type="button" class="btn ${u.status==='active'?'danger':'secondary'}" data-change-status="${esc(u.id)}">${u.status==='active'?'Suspend account':'Restore account'}</button>`}</div></div></section>
  <section class="drawer-section"><div class="drawer-section-head"><h3>Message activity</h3></div><div class="drawer-section-body"><div class="drawer-stats"><div class="drawer-stat"><b>${fmt(d.stats.incoming)}</b><small>Incoming</small></div><div class="drawer-stat"><b>${fmt(d.stats.ai_sent)}</b><small>AI sent</small></div><div class="drawer-stat"><b>${fmt(d.stats.failed)}</b><small>Failures</small></div></div></div></section>
  <section class="drawer-section"><div class="drawer-section-head"><h3>Messaging methods</h3></div><div class="drawer-section-body">${channelHtml}</div></section>
  <section class="drawer-section"><div class="drawer-section-head"><h3>Per-user feature overrides</h3></div><div class="drawer-section-body"><p class="muted drawer-caption">Individual settings can disable access; global OFF remains authoritative.</p>${overrideRows||'<span class="muted">Load Feature Flags to manage user overrides.</span>'}</div></section>
  <section class="drawer-section"><div class="drawer-section-head"><h3>Recent user activity</h3></div><div class="drawer-section-body">${d.events.length?d.events.map(e=>`<div class="drawer-event"><strong>${esc(String(e.event).replace(/_/g,' '))}</strong><small>${esc(date(e.created_at))} · ${esc(e.detail||'')}</small></div>`).join(''):'<span class="muted">No events yet.</span>'}</div></section>`;
}
function askConfirmation({title,description,confirm='Confirm change',symbol='◇',handler}){
  state.modalAction=handler;$('#modal-title').textContent=title;$('#modal-description').textContent=description;$('#modal-symbol').textContent=symbol;$('#modal-confirm').textContent=confirm;$('#modal-reason').value='';$('#modal-error').hidden=true;$('#modal-overlay').hidden=false;$('#modal-reason').focus();
}
function closeModal(){state.modalAction=null;$('#modal-overlay').hidden=true;}
async function confirmModal(){
  if(!state.modalAction)return;
  const reason=$('#modal-reason').value.trim();
  if(reason.length<5){$('#modal-error').textContent='Please provide a reason of at least 5 characters.';$('#modal-error').hidden=false;return;}
  const btn=$('#modal-confirm');btn.disabled=true;$('#modal-error').hidden=true;
  try{await state.modalAction(reason);closeModal();toast('Change saved and audit event recorded.');}
  catch(error){$('#modal-error').textContent=error.message;$('#modal-error').hidden=false;toast(error.message,true);}
  finally{btn.disabled=false;}
}
function flagChange(key){
  const flag=state.flags.find(f=>f.key===key);if(!flag)return;
  askConfirmation({title:`${flag.enabled?'Disable':'Enable'} ${flag.label}?`,description:`This changes access for all users. ${flag.enabled?'New requests will be blocked on the server. In-flight sends cannot be recalled.':'Requests will be permitted again, subject to individual restrictions.'}`,confirm:flag.enabled?'Disable feature':'Enable feature',symbol:'◇',handler:async reason=>{await api('admin-flag',{method:'POST',body:{key,enabled:!flag.enabled,reason}});await loadFlags();if(state.userDetails){state.userDetails=await api('admin-user',{params:{id:state.userDetails.user.id}});renderUserDrawer();}}});
}
function userStatus(id){
  const d=state.userDetails;if(!d||d.user.id!==id)return;const blocked=d.user.status==='active';
  askConfirmation({title:blocked?'Suspend user account?':'Restore user account?',description:blocked?'This revokes sessions, disables that user’s messaging channels and blocks companion/webhook processing.':'This restores sign-in access. Channels remain disabled until the user intentionally re-enables them.',confirm:blocked?'Suspend user':'Restore user',symbol:blocked?'!':'✓',handler:async reason=>{await api('admin-user-status',{method:'POST',body:{userId:id,status:blocked?'suspended':'active',reason}});await Promise.all([loadUsers(),loadSummary()]);await openUser(id);}});
}
function overrideUserFlag(key){
  const d=state.userDetails;if(!d)return;const select=$(`[data-override-select="${CSS.escape(key)}"]`);if(!select)return;
  const value=select.value==='default'?null:select.value==='allow';const flag=state.flags.find(f=>f.key===key);
  askConfirmation({title:`Update ${flag?.label||key} for ${d.user.name}?`,description:value===null?'Remove the user-specific override and follow the global setting.':value?'Allow this feature only when the global flag is ON.':'Block this feature for this user, even when the global flag is ON.',confirm:'Save user override',handler:async reason=>{await api('admin-user-flag',{method:'POST',body:{userId:d.user.id,key,enabled:value,reason}});await openUser(d.user.id);}});
}
function downloadCsv(){
  const headers=['Time','Actor','Event','Severity','Target','Detail'];
  const rows=state.audit.map(item=>[date(item.created_at),item.actor_email||'',item.event||'',item.severity||'',item.target_email||'',item.detail||'']);
  // Protect Excel users from CSV formula injection when exporting user-supplied metadata.
  const cell=value=>{let text=String(value??'');if(/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
  const blob=new Blob([[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`replypilot-${state.auditSource}-activity-page-${state.auditPage}.csv`;a.click();URL.revokeObjectURL(url);toast('Exported only the currently visible page (no private messages).');
}

document.addEventListener('click',e=>{
  const nav=e.target.closest('[data-page]');if(nav){navigate(nav.dataset.page);return;}
  const go=e.target.closest('[data-goto]');if(go){navigate(go.dataset.goto);return;}
  const open=e.target.closest('[data-open-user]');if(open){if(!state.flags.length){loadFlags().then(()=>openUser(open.dataset.openUser));}else openUser(open.dataset.openUser);return;}
  const flag=e.target.closest('[data-toggle-flag]');if(flag){flagChange(flag.dataset.toggleFlag);return;}
  const change=e.target.closest('[data-change-status]');if(change){userStatus(change.dataset.changeStatus);return;}
  const override=e.target.closest('[data-override-save]');if(override){overrideUserFlag(override.dataset.overrideSave);return;}
  const page=e.target.closest('[data-page-dir]');if(page){if(page.dataset.pageDir.startsWith('users-')){state.usersPage+=page.dataset.pageDir.endsWith('next')?1:-1;loadUsers();}else{state.auditPage+=page.dataset.pageDir.endsWith('next')?1:-1;loadActivity();}return;}
  const source=e.target.closest('[data-source]');if(source){state.auditSource=source.dataset.source;state.auditPage=1;$$('[data-source]').forEach(btn=>btn.classList.toggle('active',btn===source));loadActivity();}
});
$('#mobile-menu').addEventListener('click',()=>$('#side').classList.toggle('open'));
$('#refresh').addEventListener('click',()=>reloadCurrent());
$('#users-reload').addEventListener('click',loadUsers);
$('#user-search').addEventListener('input',e=>{clearTimeout(searchTimeout);searchTimeout=setTimeout(()=>{state.usersSearch=e.target.value.trim();state.usersPage=1;loadUsers();},300);});
$('#user-status-filter').addEventListener('change',e=>{state.usersStatus=e.target.value;state.usersPage=1;loadUsers();});
$('#audit-search').addEventListener('input',e=>{clearTimeout(searchTimeout);searchTimeout=setTimeout(()=>{state.auditSearch=e.target.value.trim();state.auditPage=1;loadActivity();},300);});
$('#audit-severity').addEventListener('change',e=>{state.auditSeverity=e.target.value;state.auditPage=1;loadActivity();});
$('#audit-export').addEventListener('click',downloadCsv);
$('#drawer-close').addEventListener('click',closeUser);$('#drawer-overlay').addEventListener('click',closeUser);
$('#modal-cancel').addEventListener('click',closeModal);$('#modal-confirm').addEventListener('click',confirmModal);
$('#modal-overlay').addEventListener('click',e=>{if(e.target===$('#modal-overlay'))closeModal();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#modal-overlay').hidden)closeModal();else if(!$('#user-drawer').hidden)closeUser();}});
// Refresh overview metadata automatically, but never during a pending mutation.
setInterval(()=>{if(!document.hidden && state.page==='overview' && $('#modal-overlay').hidden && !$('#console').hidden)loadSummary();},60000);
$('#global-admin-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const btn=$('#global-admin-submit');const error=$('#global-admin-error');
  const password=$('#global-admin-password').value;
  error.hidden=true;btn.disabled=true;btn.textContent='Signing in…';
  try {
    await api('admin-login',{method:'POST',body:{email:$('#global-admin-email').value,password}});
    $('#global-admin-password').value='';
    $('#loading').hidden=false;$('#admin-login').hidden=true;
    await start();
  } catch(err) {
    error.textContent=err.message||'Unable to sign in.';error.hidden=false;
    $('#global-admin-password').value='';
  } finally {btn.disabled=false;btn.textContent='Sign in as Global Admin →';}
});
$('#toggle-admin-password').addEventListener('click',()=>{
  const el=$('#global-admin-password');const show=el.type==='password';
  el.type=show?'text':'password';$('#toggle-admin-password').textContent=show?'Hide':'Show';
  $('#toggle-admin-password').setAttribute('aria-label',show?'Hide password':'Show password');
});
$('#admin-signout').addEventListener('click',async()=>{
  try{await api('logout',{method:'POST',body:{}});}catch{}
  state.user=null;state.summary=null;showGlobalAdminLogin();
});
start();
