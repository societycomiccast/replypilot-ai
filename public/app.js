/* ReplyPilot Cloud v1.4 — browser dashboard. No mock AI, no simulated delivery status. */
const $ = (selector,scope=document)=>scope.querySelector(selector);
const $$ = (selector,scope=document)=>[...scope.querySelectorAll(selector)];
const esc = (value='')=>String(value??'').replace(/[&<>"']/g, v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const iso = val => val ? new Date(val).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}) : '—';
const short = val => String(val||'').slice(0,2).toUpperCase();
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
const state={user:null,data:null,threads:[],activeThread:null,threadData:null,filter:'',view:'overview',authMode:'login',chat:{threadId:null,messages:[],hasMore:false,nextCursor:null},loadingOlder:false,openThreadSeq:0,coach:{lastQuestion:'',lastReply:'',previewReply:'',lessons:[]},insights:{settings:null,dates:[],current:null,selectedDate:''},pairings:{}};
let toastTimer;
function toast(message,error=false){const el=$('#toast');el.textContent=message;el.classList.toggle('error',error);el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),5000);}
async function api(op,{method='GET',body,params={}}={}){
  const qs=new URLSearchParams({op});
  for(const [key,value] of Object.entries(params))if(value!==undefined && value!==null && value!=='')qs.set(key,value);
  const response=await fetch(`/api?${qs.toString()}`,{method,headers:body?{'Content-Type':'application/json'}:{},credentials:'same-origin',body:body?JSON.stringify(body):undefined});
  const data=await response.json().catch(()=>({error:'Server returned an invalid response.'}));
  if(!response.ok||data.ok===false)throw Object.assign(new Error(data.error||`Request failed (HTTP ${response.status}).`),{status:response.status});
  return data;
}
async function busy(button,task){const saved=button?.innerHTML;if(button)button.disabled=true;try{return await task();}catch(error){toast(error.message||'Unexpected error.',true);return null;}finally{if(button){button.disabled=false;button.innerHTML=saved;}}}
function visibility(screen){['deployment-error','auth-screen','app'].forEach(id=>{const el=document.getElementById(id);el.hidden=id!==screen;});$('#mobile-tabs').hidden=screen!=='app';}
async function load(){
  visibility('auth-screen');
  try{
    const res=await api('health');
    if(!res.configured?.database||!res.configured?.encryption){showConfig(res.configured);return;}
  }catch(error){showConfig(null,error.message);return;}
  await bootstrap();
}
function showConfig(config,error){visibility('deployment-error');$('#config-checks').innerHTML=`<span class="${config?.database?'ok':''}">DATABASE_URL ${config?.database?'✓':'✕'}</span><span class="${config?.encryption?'ok':''}">ENCRYPTION_KEY ${config?.encryption?'✓':'✕'}</span>`;if(error)toast(error,true);}
function authScreen(){visibility('auth-screen');$('#auth-error').hidden=true;}
async function bootstrap(){
  try{
    const data=await api('bootstrap');state.data=data;state.user=data.user;
    visibility('app');renderAll();
    if(new URLSearchParams(window.location.search).get('view')==='setup')switchView('setup');
  }catch(error){if(error.status===401){authScreen();return;}if(error.status===503){showConfig(null,error.message);return;}authScreen();toast(error.message,true);}
}
function authTab(mode){state.authMode=mode;$('#tab-login').classList.toggle('active',mode==='login');$('#tab-register').classList.toggle('active',mode==='register');$('#name-field').hidden=mode!=='register';$('#auth-name').required=mode==='register';$('#auth-submit').innerHTML=(mode==='login'?'Log in':'Create account')+' <svg><use href="#ic-arrow"/></svg>';$('#auth-password').autocomplete=mode==='login'?'current-password':'new-password';$('#auth-error').hidden=true;}
function switchView(view){
  if(!['overview','inbox','setup','studio','brief','activity','help'].includes(view))return;
  state.view=view;$$('.page').forEach(x=>x.classList.toggle('active',x.id===`view-${view}`));$$('[data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===view));
  const names={overview:['Overview','Dashboard'],inbox:['Conversations','Unified inbox'],setup:['Connections','Get started'],studio:['AI Studio','Personalization'],brief:['Daily brief','AI conversation insights'],activity:['Activity log','Events'],help:['Help','Setup guide']};
  $('#top-section').textContent=names[view][0];$('#top-trail').textContent=names[view][1];window.scrollTo({top:0,behavior:'instant'});
  if(view==='inbox')loadInbox();if(view==='setup')void refreshPairings();if(view==='brief')loadBriefs();if(view==='activity')loadActivity();
}
function channel(platform){return state.data?.channels?.find(c=>c.platform===platform)||null;}
function renderAll(){
  if(!state.data)return;
  const data=state.data,pref=data.preferences;
  $('#workspace-name').textContent=pref.business_name;$('#sidebar-user').textContent=data.user.email;$('#top-avatar').textContent=short(data.user.name);$('#inbox-count').textContent=data.stats.conversations;
  $('#admin-nav').hidden=data.user.role!=='admin';
  $('#global-toggle').checked=pref.auto_enabled;
  const features=data.features||{};
  const policyKeys=['ai_auto_reply','whatsapp','instagram','whatsapp_personal','whatsapp_official','instagram_personal','instagram_official'];
  const blocked=policyKeys.filter(key=>features[key] && !features[key].enabled);
  $('#admin-policy-banner').hidden=!blocked.length;
  $('#policy-banner-text').textContent=blocked.length?'Some AI or channel capabilities are disabled by your administrator ('+blocked.join(', ').replaceAll('_',' ')+'). Changes to your personal settings will not override these limits.':'';
  $('#global-toggle').disabled=features.ai_auto_reply?.enabled===false;
  $('#ai-auto').disabled=features.ai_auto_reply?.enabled===false;
  $('#playground-form button').disabled=features.ai_playground?.enabled===false;
  const cloud=$('#cloud-status');cloud.classList.toggle('bad',!data.cloudflare.configured);cloud.innerHTML=data.cloudflare.configured?'<i></i> Cloudflare AI configured':'<i></i> AI not connected';
  renderOverview();renderSetup();renderStudio();renderActivity(data.events||[]);renderInsightSettings();
  loadLessons();
  if(!data.cloudflare.configured)switchView('setup');else if(state.view==='setup')switchView('setup');else switchView(state.view||'overview');
}
function channelDetail(ch){
  if(!ch) return 'Not configured';
  if(!ch.enabled) return (ch.mode==='official'?'Official API':'Windows companion')+' · Paused';
  if(ch.mode==='official') return ch.lastSeen?'Official API · webhook received':'Official API · waiting for webhook';
  const recent=ch.lastSeen&&(Date.now()-new Date(ch.lastSeen).getTime()<180000);
  return recent?'Windows companion · active':'Windows companion · not online recently';
}
function renderOverview(){
  const d=state.data;$('#metric-conv').textContent=d.stats.conversations;$('#metric-incoming').textContent=d.stats.inbound;$('#metric-sent').textContent=d.stats.sent;$('#metric-pending').textContent=d.stats.queued;
  ['whatsapp','instagram'].forEach(p=>{const c=channel(p);$('#'+(p==='whatsapp'?'wa':'ig')+'-mini').textContent=channelDetail(c);$('#'+(p==='whatsapp'?'wa':'ig')+'-dot').classList.toggle('ok',Boolean(c?.enabled&&(c.mode==='official'?c.lastSeen:(c.lastSeen&&Date.now()-new Date(c.lastSeen).getTime()<180000))));});
  const steps=[true,d.cloudflare.configured,d.channels.some(c=>c.enabled&&Boolean(c.lastSeen))];$('#progress-label').textContent=`${steps.filter(Boolean).length} of 3 completed`;
  ['check-database','check-cf','check-channel'].forEach((id,i)=>{$('#'+id).classList.toggle('complete',steps[i]);$('#'+id).textContent=steps[i]?'✓':i+1;});
  const title=d.features?.ai_auto_reply?.enabled===false?'AI paused by platform admin':d.preferences.auto_enabled?'AI automation is enabled':'Automation is paused';$('#automation-title').textContent=title;
  $('#automation-description').textContent=d.features?.ai_auto_reply?.enabled===false?'The platform administrator disabled automatic AI replies.':d.preferences.auto_enabled?(d.channels.some(c=>c.enabled)?'Replies require Cloudflare, a connected channel and sender permission if Pilot Mode is on.':'Connect a messaging channel to begin.'):'No messages will be auto-sent until this switch is enabled.';
}
function fieldVal(form,name){return form.querySelector(`[name="${name}"]`)?.value||'';}
function renderSetup(){
  const d=state.data;$('#cf-step-status').textContent=d.cloudflare.configured?'✓ Verified account':'Not connected';$('#cf-account').value=d.cloudflare.accountId||'';$('#cf-token').value='';$('#cf-model').value=d.cloudflare.model||'@cf/google/gemma-4-26b-a4b-it';
  for(const p of ['whatsapp','instagram']){
    const c=channel(p),form=$(`#form-${p}`),mode=form.querySelector('[name="mode"]');mode.value=c?.mode||'companion';form.querySelector('[name="enabled"]').checked=c?.enabled||false;
    for(const option of mode.options){const key=p+'_'+(option.value==='companion'?'personal':'official');option.disabled=d.features?.[p]?.enabled===false || d.features?.[key]?.enabled===false;}
    form.querySelector('[name="enabled"]').disabled=d.features?.[p]?.enabled===false || d.features?.[p+'_'+(mode.value==='companion'?'personal':'official')]?.enabled===false;
    form.querySelector('[name="providerId"]').value=c?.providerId||'';form.querySelector('[name="accessToken"]').value='';form.querySelector('[name="appSecret"]').value='';toggleOfficialFields(p);
    $(`#${p}-form-status`).textContent=!c?'Not configured':`${c.mode==='official'?'Meta API':'Windows companion'} · ${c.enabled?'Enabled':'Paused'}${c.lastSeen?' · Last event '+iso(c.lastSeen):' · no events yet'}`;
    $(`#${p}-form-dot`).classList.toggle('ok',Boolean(c?.enabled&&c.lastSeen&&(c.mode==='official'||Date.now()-new Date(c.lastSeen).getTime()<180000)));
    const webhook=$(`#${p==='whatsapp'?'wa':'ig'}-webhook`);
    if(c?.mode==='official'&&c.webhookUrl)showWebhook(webhook,c.webhookUrl,c.verifyToken);
    else webhook.hidden=true;
  }
}
function showWebhook(el,url,verify){el.hidden=false;el.innerHTML=`<label>1. Copy this callback URL into Meta Webhooks</label><div class="copy-row"><code>${esc(url)}</code><button type="button" class="button outline" data-copy-text="${esc(url)}">Copy</button></div><label>2. Use this verify token (not your Cloudflare token)</label><div class="copy-row"><code>${esc(verify)}</code><button type="button" class="button outline" data-copy-text="${esc(verify)}">Copy</button></div><p class="tiny muted">3. Subscribe to message events in your Meta app. Meta must approve necessary permissions before you can serve public users.</p>`;}
function toggleOfficialFields(p){
  const form=$(`#form-${p}`),isOfficial=form.querySelector('[name="mode"]').value==='official';
  const feats=state.data?.features||{};
  form.querySelector('[name="enabled"]').disabled=feats[p]?.enabled===false || feats[p+'_'+(isOfficial?'official':'personal')]?.enabled===false;
  form.querySelector('.official-fields').hidden=!isOfficial;
  form.querySelector('.companion-fields').hidden=isOfficial;
  $(`#${p==='whatsapp'?'wa-pairing-panel':'ig-login-panel'}`).hidden=isOfficial;
  form.querySelector('.method-hint').textContent=isOfficial
    ? 'Optional: this method requires a Meta Developer app, credentials and webhook setup.'
    : (p==='whatsapp' ? 'Default: QR pairing is displayed directly on this page while the companion runs.' : 'Default: sign in below; encrypted credentials go only to the running companion.');
}

// Browser pairing uses the companion's live status; Netlify never runs a personal-account session.
async function refreshPairings(){
  if(!state.user || state.view!=='setup')return;
  for(const p of ['whatsapp','instagram']){
    const ch=channel(p), mode=$(`#${p==='whatsapp'?'wa':'ig'}-mode`).value;
    if(mode!=='companion')continue;
    if(!ch?.enabled || ch.mode!=='companion'){
      renderPairing(p,{status:'not_enabled',online:false});continue;
    }
    try{
      const response=await api('companion-status',{params:{platform:p}});
      state.pairings[p]=response.pairing;
      renderPairing(p,response.pairing);
    }catch(err){renderPairing(p,{status:'error',online:false,error:err.message});}
  }
}
function renderPairing(platform,data){
  const isWa=platform==='whatsapp';
  const text=$(isWa?'#wa-pair-state':'#ig-pair-state');
  const qr=$('#wa-qr-wrap'),img=$('#wa-pair-qr'),form=$('#ig-browser-login');
  const messages={
    not_enabled:'Enable this personal-account channel and click Save first.',
    offline:'Helper offline. Download the single Windows ZIP, configure your cloud key, and start this channel. Pairing will appear here.',
    connecting:'Connecting to the messaging service...',
    scan_qr:'QR ready. Scan from WhatsApp on your phone > Linked devices > Link a device.',
    connected:`Connected${data.account?' as '+data.account:''}. Keep the Windows companion running for replies.`,
    disconnected:'Connection interrupted. Restart or reconnect the Windows helper.',
    logged_out:'WhatsApp signed out. Clear only its local auth session and restart the helper to get a new QR.',
    login_required:'Instagram login ready. Enter your credentials below to authenticate on your own running computer.',
    logging_in:'Instagram is checking your login. Approve any security prompt in the Instagram app.',
    login_failed:`Instagram login failed${data.error?' ('+data.error+')':''}. Check credentials, 2FA, or Instagram security prompts and retry.`,
    error:`Companion error${data.error?': '+data.error:''}. Check the helper console for details.`
  };
  text.textContent=messages[data.status]||'Waiting for companion status...';
  text.classList.toggle('connected',data.status==='connected');
  text.classList.toggle('error',data.status==='error'||data.status==='login_failed');
  if(isWa){
    const visible=data.status==='scan_qr' && typeof data.qrDataUrl==='string';
    qr.hidden=!visible;
    if(visible&&img.src!==data.qrDataUrl)img.src=data.qrDataUrl;
    if(!visible)img.removeAttribute('src');
  }else{
    const loginReady=['login_required','login_failed'].includes(data.status)&&Boolean(data.publicKey)&&data.online===true;
    form.hidden=!loginReady;
  }
}
function base64UrlOf(bytes){
  let out='';for(const v of new Uint8Array(bytes))out+=String.fromCharCode(v);
  return btoa(out).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function encryptInstagramForCompanion({username,password,code},pem){
  if(!crypto?.subtle)throw new Error('This browser must use HTTPS for secure login.');
  const base64=pem.replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----/g,'').replace(/\s/g,'');
  const der=Uint8Array.from(atob(base64),x=>x.charCodeAt(0));
  const publicKey=await crypto.subtle.importKey('spki',der,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
  const symmetricKey=crypto.getRandomValues(new Uint8Array(32));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const aes=await crypto.subtle.importKey('raw',symmetricKey,{name:'AES-GCM'},false,['encrypt']);
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,new TextEncoder().encode(JSON.stringify({username,password,code})));
  const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},publicKey,symmetricKey);
  symmetricKey.fill(0);
  return {wrappedKey:base64UrlOf(wrapped),iv:base64UrlOf(iv),ciphertext:base64UrlOf(ciphertext)};
}

function renderStudio(){const pref=state.data.preferences;$('#ai-business').value=pref.business_name||'';$('#ai-tone').value=pref.tone||'Friendly & concise';$('#ai-prompt').value=pref.prompt||'';$('#ai-knowledge').value=pref.knowledge||'';$('#ai-max').value=pref.max_reply_tokens||170;$('#ai-max-value').textContent=$('#ai-max').value;$('#ai-auto').checked=pref.auto_enabled;$('#ai-pilot').checked=pref.pilot_mode;}
function collectPreferences(){return {businessName:$('#ai-business').value,prompt:$('#ai-prompt').value,knowledge:$('#ai-knowledge').value,tone:$('#ai-tone').value,maxReplyTokens:Number($('#ai-max').value),autoEnabled:$('#ai-auto').checked,pilotMode:$('#ai-pilot').checked};}
async function savePreferences(button){return busy(button,async()=>{const response=await api('preferences',{method:'POST',body:collectPreferences()});if(response.ok){toast('Assistant settings saved.');state.data.preferences={...state.data.preferences,business_name:$('#ai-business').value,prompt:$('#ai-prompt').value,knowledge:$('#ai-knowledge').value,tone:$('#ai-tone').value,max_reply_tokens:Number($('#ai-max').value),auto_enabled:$('#ai-auto').checked,pilot_mode:$('#ai-pilot').checked};renderOverview();$('#global-toggle').checked=$('#ai-auto').checked;}});}
function localMessage(item, coached=false){return `<div class="message-preview ${item.direction==='incoming'?'in':'out'} ${coached?'coached':''}"><label>${item.direction==='incoming'?'TEST CUSTOMER':coached?'✎ IMPROVED PREVIEW':'✦ CLOUDFLARE AI'}</label>${esc(item.body)}</div>`;}
function coachStatus(message,kind=''){const notice=$('#coach-notice');notice.textContent=message;notice.className='coach-notice '+kind;}
function coachingEnabled(){return state.data?.features?.ai_coaching?.enabled===true && state.data?.features?.ai_playground?.enabled===true;}
function currentLesson(){return {instruction:$('#coach-instruction').value.trim(),exampleCustomer:state.coach.lastQuestion||'',preferredReply:$('#coach-preferred').value.trim()};}
function updateCoachButtons(){const enabled=coachingEnabled() && !!state.coach.lastQuestion && currentLesson().instruction.length>=8;$('#coach-preview').disabled=!enabled;$('#coach-save').disabled=!enabled;}
function renderCoach(){
  const enabled=coachingEnabled();
  for(const item of ['coach-instruction','coach-preferred'])$(`#${item}`).disabled=!enabled;
  const box=$('#coach-lessons'), lessons=state.coach.lessons||[];
  $('#coach-count').textContent=String(lessons.filter(l=>l.enabled).length)+' active';
  box.innerHTML=enabled?(lessons.length?lessons.map(l=>`<article class="coach-lesson ${l.enabled?'':'off'}">
    <p>${esc(l.instruction)}</p>
    ${l.example_customer?`<small>Example question: ${esc(l.example_customer)}</small>`:''}
    ${l.preferred_reply?`<small>Ideal answer: ${esc(l.preferred_reply)}</small>`:''}
    <div class="coach-lesson-footer"><span class="${l.enabled?'history-all':'muted tiny'}">${l.enabled?'● Active':'○ Paused'} · ${esc(iso(l.created_at))}</span>
    <div><button data-lesson-toggle="${esc(l.id)}" data-enable="${l.enabled?'false':'true'}">${l.enabled?'Pause':'Enable'}</button>
    <button class="lesson-delete" data-lesson-delete="${esc(l.id)}">Delete</button></div></div></article>`).join(''):'<div class="coach-empty">No teaching notes saved. Test a message, preview a correction, then save it here.</div>'):'<div class="coach-empty">Teaching notes or AI Playground have been disabled by your administrator.</div>';
  if(!state.coach.lastQuestion)$('#coach-context').textContent='Start by testing a customer message above.';
  updateCoachButtons();
}
async function loadLessons(){
  if(!state.data || !state.data.features?.ai_coaching?.enabled){state.coach.lessons=[];renderCoach();return;}
  try{const res=await api('coach-list');state.coach.lessons=res.lessons;renderCoach();}
  catch(e){coachStatus('Could not load lessons: '+e.message,'warn');}
}
async function testPlaygroundQuestion(text,previewLesson=null){
  const data=await api('ai-playground',{method:'POST',body:{message:text,draft:collectPreferences(),...(previewLesson?{previewLesson}:{})}});
  const target=$('#playground-result');
  if(previewLesson){$$('.message-preview.coached',target).forEach(node=>node.remove());}
  target.insertAdjacentHTML('beforeend',localMessage({direction:'outgoing',body:data.reply},!!previewLesson));
  target.scrollTop=target.scrollHeight;
  return data;
}
const byId=(x,y)=>x.id.localeCompare(y.id);
function mergeMessages(older,newer){
  const byKey=new Map();for(const m of [...older,...newer])byKey.set(m.id,m);
  return [...byKey.values()].sort((a,b)=>{const time=new Date(a.created_at)-new Date(b.created_at);return time||byId(a,b);});
}
function messageMarkup(messages){return messages.length?messages.map(m=>`<div class="bubble-wrap ${m.direction==='incoming'?'incoming':'outgoing'}"><div class="bubble-body">${esc(m.body)}</div><div class="bubble-info ${m.status==='failed'?'failed':m.status==='queued'?'queued':''}">${esc(m.source==='ai'?'✦ AI':m.source==='manual'?'You':'Customer')} · ${esc(m.status)} · ${esc(iso(m.created_at))}${m.error?' · '+esc(m.error):''}</div></div>`).join(''):'<div class="empty-mini">No messages in this conversation.</div>';}
function updateHistoryControls(){
  const chat=state.chat;
  const count=$('#chat-history-meta');if(!count)return;
  count.innerHTML=`<strong>${chat.messages.length}</strong> ${chat.hasMore?'recent messages loaded · scroll up for older':'messages · complete history loaded'}`;
  const btn=$('#load-older');btn.hidden=!chat.hasMore;btn.disabled=state.loadingOlder;btn.textContent=state.loadingOlder?'Loading history…':'↑ Load older messages';
}
function updateJumpButton(){const el=$('#message-list'),btn=$('#jump-latest');if(!el||!btn)return;btn.hidden=el.scrollHeight-el.clientHeight-el.scrollTop<120;}
async function loadInbox(){
  try{
    const response=await api('inbox',{params:state.filter?{platform:state.filter}:{}});
    state.threads=response.conversations;renderThreadList();
    if(state.activeThread && response.conversations.some(t=>t.id===state.activeThread))await openThread(state.activeThread,{preserve:true});
    else if(response.conversations.length)await openThread(response.conversations[0].id);
    else{$('#conversation-panel').innerHTML=`<div class="empty-conversation"><div class="empty-convo-icon">✉</div><h3>No messages yet</h3><p>Connect WhatsApp or Instagram, then send an incoming message from a second account.</p><button class="button outline" data-go="setup">Set up a channel →</button></div>`;state.activeThread=null;state.chat={threadId:null,messages:[],hasMore:false,nextCursor:null};}
  }catch(error){toast(error.message,true);}
}
function renderThreadList(){const text=$('#search-threads').value.toLowerCase().trim();const list=state.threads.filter(t=>(t.displayName+' '+t.senderId+' '+t.lastBody).toLowerCase().includes(text));$('#thread-list').innerHTML=list.length?list.map(t=>`<button class="thread-item ${t.id===state.activeThread?'active':''}" data-thread="${esc(t.id)}"><span class="thread-avatar">${esc(short(t.displayName))}</span><span class="thread-info"><strong>${esc(t.displayName)}</strong><p>${esc(t.lastBody||'New conversation')}</p><span class="thread-meta">${t.platform==='whatsapp'?'◉ WA':'◎ IG'} · ${esc(t.eligibility)}</span></span><time class="thread-time">${esc(iso(t.lastActivity))}</time></button>`).join(''):'<div class="empty-mini">No conversations found for this filter.</div>';}
async function openThread(id,{preserve=false}={}){
  const sequence=++state.openThreadSeq;
  const isSame=state.chat.threadId===id;
  const currentEl=$('#message-list'), previousTop=currentEl?.scrollTop||0;
  const wasAtBottom=!currentEl || currentEl.scrollHeight-currentEl.clientHeight-previousTop<100;
  try{
    const response=await api('thread',{params:{id}});
    if(sequence!==state.openThreadSeq)return;
    state.activeThread=id;
    state.threadData=response;
    if(preserve && isSame){
      state.chat.messages=mergeMessages(state.chat.messages,response.messages);
      // Retain the oldest loaded cursor. New messages must not erase pagination position.
      // Keep the oldest cursor, including null when all historical messages are loaded.
      // Repeated inbox refreshes must not reset a fully explored conversation.
    }else state.chat={threadId:id,messages:response.messages,hasMore:response.hasMore,nextCursor:response.nextCursor};
    state.chat.threadId=id;
    renderThreadList();renderConversation({...response,messages:state.chat.messages});
    const list=$('#message-list');if(list)list.scrollTop=preserve && isSame && !wasAtBottom ? previousTop : list.scrollHeight;
    updateJumpButton();
  }catch(error){toast(error.message,true);}
}
function renderConversation(payload){
  const {thread,status}=payload;
  const initials=short(thread.display_name),latestError=thread.last_error;
  const statusText=status.text+(latestError?` Last error: ${latestError}`:'');
  $('#conversation-panel').innerHTML=`<div class="conversation-head"><span class="thread-avatar">${esc(initials)}</span><span class="person"><strong>${esc(thread.display_name)}</strong><small>${thread.platform==='whatsapp'?'WhatsApp':'Instagram'} · ${esc(thread.sender_id)}</small></span><div class="conversation-actions"><button class="button outline" id="allow-contact">${thread.allowed?'Disallow':'Allow sender'}</button><button class="button ${thread.handoff?'primary':'outline'}" id="handoff-contact">${thread.handoff?'Resume AI':'Human takeover'}</button></div></div>
  <div class="reply-state ${status.ok?'':'warn'} ${latestError?'error':''}"><span>${status.ok?'✓':'⚠'} ${esc(statusText)}</span><button class="button outline" id="retry-reply">Retry latest AI reply</button></div>
  <details class="contact-memory-card"><summary>✦ What AI remembers about this contact <span>${payload.contactMemory?'Previous daily notes available':'No saved daily notes yet'}</span></summary><p>${payload.contactMemory?esc(payload.contactMemory):'Generate a daily brief for a completed day to build contact-specific context. Recent messages remain available to AI even without saved notes.'}</p><button class="button outline" type="button" data-go="brief">Open daily brief →</button></details>
  <div class="messages-toolbar"><span class="history-count" id="chat-history-meta"></span><button type="button" class="button outline" id="load-older">↑ Load older messages</button></div>
  <div class="message-scroll-frame"><div class="messages-list" id="message-list" role="log" aria-label="Message history" tabindex="0">${messageMarkup(state.chat.messages)}</div><button type="button" class="jump-latest" id="jump-latest" hidden>↓ Latest messages</button></div>
  <form class="composer" id="reply-form"><input id="reply-body" placeholder="Write a personal reply..." maxlength="1000" aria-label="Your reply"/><button class="button primary" ${state.data?.features?.manual_replies?.enabled===false?'disabled title="Disabled by administrator"':''}><svg><use href="#ic-send"/></svg> Send</button></form>`;
  updateHistoryControls();
  $('#allow-contact').addEventListener('click',()=>changeThread({allowed:!thread.allowed}));
  $('#handoff-contact').addEventListener('click',()=>changeThread({handoff:!thread.handoff}));
  $('#retry-reply').addEventListener('click',()=>busy($('#retry-reply'),async()=>{const res=await api('retry',{method:'POST',body:{threadId:thread.id}});toast(res.result.detail||res.result.status,res.result.status==='failed');await openThread(thread.id,{preserve:true});await refreshStats();}));
  $('#reply-form').addEventListener('submit',async e=>{e.preventDefault();const text=$('#reply-body').value.trim();if(!text)return;await busy($('#reply-form button'),async()=>{const res=await api('manual-reply',{method:'POST',body:{threadId:thread.id,text}});toast(res.result.status==='queued'?'Message queued for companion; not yet delivered.':'Manual reply accepted by provider.');await openThread(thread.id,{preserve:true});await refreshStats();});});
  $('#load-older').addEventListener('click',loadOlderMessages);
  $('#jump-latest').addEventListener('click',()=>{const list=$('#message-list');if(list){list.scrollTop=list.scrollHeight;updateJumpButton();}});
  $('#message-list').addEventListener('scroll',()=>{
    updateJumpButton();const el=$('#message-list');
    if(el && el.scrollTop<48 && el.scrollHeight>el.clientHeight+5 && state.chat.hasMore && !state.loadingOlder)loadOlderMessages();
  },{passive:true});
}
async function loadOlderMessages(){
  if(state.loadingOlder || !state.chat.hasMore || !state.chat.nextCursor)return;
  const id=state.activeThread,cursor=state.chat.nextCursor;
  const list=$('#message-list');if(!list)return;
  const previousHeight=list.scrollHeight,previousTop=list.scrollTop;
  state.loadingOlder=true;updateHistoryControls();
  try{
    const response=await api('thread',{params:{id,cursor}});
    if(state.activeThread!==id || state.chat.nextCursor!==cursor)return;
    state.chat.messages=mergeMessages(response.messages,state.chat.messages);
    state.chat.hasMore=response.hasMore;state.chat.nextCursor=response.nextCursor;
    list.innerHTML=messageMarkup(state.chat.messages);
    list.scrollTop=previousTop+(list.scrollHeight-previousHeight);
    updateJumpButton();
  }catch(error){toast('Could not load older messages: '+error.message,true);}
  finally{state.loadingOlder=false;updateHistoryControls();}
}
async function changeThread(changes){const id=state.activeThread;try{await api('thread-update',{method:'POST',body:{id,...changes}});await openThread(id,{preserve:true});await loadInbox();toast('Conversation controls updated.');}catch(error){toast(error.message,true);}}
async function refreshStats(){try{const res=await api('bootstrap');state.data=res;renderOverview();$('#inbox-count').textContent=res.stats.conversations;}catch{}}
function renderActivity(events){$('#activity-items').innerHTML=events.length?events.map(e=>`<div class="event-row"><span class="event-icon ${e.severity==='error'?'error':''}">${e.severity==='error'?'!':'✓'}</span><span class="event-row-main"><strong>${esc(String(e.event||'Event').replaceAll('_',' '))}</strong><p>${esc(e.detail||'')}</p></span><time>${esc(iso(e.created_at))}</time></div>`).join(''):'<div class="empty-mini">No activity yet. Events will appear here when messages arrive or settings change.</div>';}
async function loadActivity(){try{const response=await api('activity');renderActivity(response.events);}catch(e){toast(e.message,true);}}

// -------- Daily briefs & per-contact continuity (Cloud v1.4) --------
function dayAtZone(zone, now=new Date()) {
  try {
    const pieces=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
    const p=key=>pieces.find(item=>item.type===key)?.value;
    return `${p('year')}-${p('month')}-${p('day')}`;
  } catch {return now.toISOString().slice(0,10);}
}
function yesterday(day){const date=new Date(day+'T00:00:00Z');date.setUTCDate(date.getUTCDate()-1);return date.toISOString().slice(0,10);}
function renderInsightSettings(){
  const settings=state.data?.insights || {timezone:'UTC',enabled:false,memory_enabled:true};
  state.insights.settings=settings;
  const permitted=state.data?.features?.daily_insights?.enabled!==false;
  $('#brief-enabled').checked=!!settings.enabled;
  $('#brief-memory').checked=settings.memory_enabled!==false;
  $('#brief-timezone').value=settings.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
  $('#brief-settings').querySelectorAll('input,button').forEach(el=>el.disabled=!permitted);
  $('#brief-generate').disabled=!permitted;
  const today=dayAtZone(settings.timezone||'UTC');$('#brief-date').max=today;
  if(!state.insights.selectedDate)state.insights.selectedDate=yesterday(today);
  $('#brief-date').value=state.insights.selectedDate;
}
function briefEmpty(text){return `<div class="brief-empty"><span>✦</span><h3>${esc(text)}</h3><p>Choose a previous day and generate a summary. The original conversations remain available in your inbox.</p></div>`;}
function briefListMarkup(digests){
  return digests.length?digests.map(d=>{
    const day=String(d.day).slice(0,10),count=d.counts?.total||0;
    return `<button class="brief-day ${day===state.insights.selectedDate?'active':''}" data-brief-day="${esc(day)}"><span><strong>${esc(day)}</strong><small>${count} messages · ${d.coverage?.complete===false?'Partial':d.status==='ready'?'Ready':d.status}</small></span><span class="brief-status ${esc(d.status)}">${d.status==='ready'?'✓':'◷'}</span></button>`;
  }).join(''):'<div class="empty-mini">Your daily reports will appear here after generating them.</div>';
}
function sectionList(items,empty='Nothing recorded for this category.'){
  return Array.isArray(items)&&items.length?`<ul class="brief-bullets">${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:`<p class="brief-muted">${esc(empty)}</p>`;
}
function renderDigest(){
  const {current,selectedDate}=state.insights;
  $('#brief-current-title').textContent=selectedDate||'Daily conversation report';
  const reg=$('#brief-regenerate');reg.hidden=!current||current.status!=='ready';
  if(!current){$('#brief-current-status').textContent='No report generated yet.';$('#brief-body').innerHTML=briefEmpty('No brief for this day yet.');return;}
  if(current.status!=='ready'){
    $('#brief-current-status').textContent=current.status==='error'?'Generation failed.':current.status==='generating'?'Generation in progress.':'Report pending.';
    $('#brief-body').innerHTML=briefEmpty(current.last_error||'Report is not ready yet.');return;
  }
  const data=current.report||{},counts=current.counts||{},coverage=current.coverage||{},contacts=data.contacts||[];
  $('#brief-current-status').textContent=`${current.timezone} · ${counts.total||0} messages · ${counts.contacts||0} contacts · Generated ${iso(current.generated_at)}`;
  $('#brief-body').innerHTML=`
    <div class="brief-headline"><div><span class="brief-card-label">EXECUTIVE SUMMARY</span><h3>What happened?</h3><p>${esc(data.overview||'No summary text returned.')}</p></div><span class="brief-coverage ${coverage.complete?'ok':'partial'}">${coverage.complete?'✓ All messages included':'⚠ Partial coverage'}</span></div>
    ${coverage.complete?'':`<div class="brief-warning">${esc(coverage.note||'Some messages were not analyzed.')} Please review the original conversations for complete context.</div>`}
    ${coverage.provisional?'<div class="brief-warning">This is a preview of the current day. Later messages are not included unless you regenerate.</div>':''}
    <div class="brief-kpis"><div><strong>${Number(counts.inbound)||0}</strong><span>Incoming</span></div><div><strong>${Number(counts.aiSent)||0}</strong><span>AI sent</span></div><div><strong>${Number(counts.manualSent)||0}</strong><span>Human sent</span></div><div><strong>${Number(counts.queued)||0}</strong><span>Queued</span></div><div><strong>${Number(counts.failed)||0}</strong><span>Failed</span></div></div>
    <div class="brief-two-col"><section class="brief-section"><span class="brief-section-tag">01 · CONVERSATIONS</span><h3>What happened?</h3>${sectionList(data.whatHappened)}</section>
    <section class="brief-section"><span class="brief-section-tag">02 · RESULTS</span><h3>What actions were taken?</h3>${sectionList(data.actionsTaken,'No confirmed sent actions identified.')}</section>
    <section class="brief-section"><span class="brief-section-tag">03 · FOLLOW-UPS</span><h3>What are the next steps?</h3>${sectionList(data.nextSteps,'No outstanding next steps identified.')}</section>
    <section class="brief-section knowledge-section"><span class="brief-section-tag">04 · AI IMPROVEMENT</span><h3>Knowledge gaps to review</h3>${Array.isArray(data.knowledgeGaps)&&data.knowledgeGaps.length?data.knowledgeGaps.map((item,i)=>`<div class="brief-knowledge-item"><p>${esc(item)}</p><button class="button outline" type="button" data-knowledge-gap="${i}" title="Add a verification TODO to the editable knowledge base; nothing saved automatically">Review in AI Studio ↗</button></div>`).join(''):'<p class="brief-muted">No specific gaps were identified.</p>'}</section></div>
    <section class="brief-section brief-contact-section"><span class="brief-section-tag">05 · PEOPLE & INTENTIONS</span><h3>What did each person want?</h3>
    ${contacts.length?`<div class="brief-contact-grid">${contacts.map(c=>`<div class="brief-contact"><div class="brief-contact-name"><strong>${esc(c.name||'Contact')}</strong><small>${esc(c.platform||'')}</small></div><p><b>Intent</b> ${esc(c.whatTheyWanted||'Not identified.')}</p><p><b>Outcome</b> ${esc(c.outcome||'Unknown.')}</p><p><b>Next</b> ${esc(c.followUp||'No follow-up identified.')}</p></div>`).join('')}</div>`:'<p class="brief-muted">No individual contact notes were generated for this day.</p>'}
    </section>
    <p class="brief-footnote">Based on ${coverage.analyzedMessages??counts.analyzed??0} of ${coverage.totalMessages??counts.total??0} stored messages. These are AI interpretations, not proof that a customer intent or promised action is accurate. Check inbox history before acting.</p>`;
}
async function loadBriefs(){
  if(!state.data?.features?.daily_insights?.enabled){$('#brief-body').innerHTML=briefEmpty('Daily insights are disabled by the platform administrator.');return;}
  try{
    const r=await api('digest-list');state.insights.dates=r.digests;
    $('#brief-days').innerHTML=briefListMarkup(r.digests);
    const chosen=state.insights.selectedDate||r.digests[0]?.day;
    if(chosen)await showBrief(chosen);
  }catch(err){toast('Unable to load daily reports: '+err.message,true);}
}
async function showBrief(date){
  state.insights.selectedDate=String(date).slice(0,10);$('#brief-date').value=state.insights.selectedDate;
  $('#brief-days').innerHTML=briefListMarkup(state.insights.dates);
  const data=await api('digest-get',{params:{date:state.insights.selectedDate}});
  state.insights.current=data.digest;renderDigest();
}
async function generateBrief(force=false){
  const day=$('#brief-date').value;
  if(!day)return toast('Pick a day first.',true);
  const btn=force?$('#brief-regenerate'):$('#brief-generate');
  if(force&&!confirm('Regenerating will call Cloudflare again and may use more Neurons. Continue?'))return;
  await busy(btn,async()=>{
    $('#brief-current-status').textContent='Summarizing stored messages with Cloudflare…';
    const data=await api('digest-generate',{method:'POST',body:{date:day,force}});
    state.insights.current=data.digest;state.insights.selectedDate=day;
    renderDigest();const list=await api('digest-list');state.insights.dates=list.digests;$('#brief-days').innerHTML=briefListMarkup(list.digests);
    toast(data.reused?'Existing brief loaded.':'Daily brief saved. Check knowledge gaps and follow-ups.');
  });
}

// Event wiring
$('#retry-deployment').addEventListener('click',load);
$('#tab-login').addEventListener('click',()=>authTab('login'));
$('#tab-register').addEventListener('click',()=>authTab('register'));
$('#auth-form').addEventListener('submit',async(event)=>{event.preventDefault();const button=$('#auth-submit');button.disabled=true;$('#auth-error').hidden=true;
  try{await api(state.authMode==='login'?'login':'register',{method:'POST',body:{name:$('#auth-name').value,email:$('#auth-email').value,password:$('#auth-password').value}});$('#auth-password').value='';await bootstrap();toast(state.authMode==='register'?'Account created. Connect Cloudflare to continue.':'Welcome back!');}
  catch(error){$('#auth-error').textContent=error.message;$('#auth-error').hidden=false;}finally{button.disabled=false;}
});
$$('[data-view]').forEach(button=>button.addEventListener('click',()=>switchView(button.dataset.view)));
document.addEventListener('click',async event=>{const go=event.target.closest('[data-go]');if(go){switchView(go.dataset.go);return;}const cp=event.target.closest('[data-copy-text]');if(cp){try{await navigator.clipboard.writeText(cp.dataset.copyText);toast('Copied to clipboard.');}catch{toast('Copy is unavailable. Select the text manually.',true);}return;}const codeCopy=event.target.closest('[data-copy]');if(codeCopy){try{await navigator.clipboard.writeText(document.getElementById(codeCopy.dataset.copy).textContent);toast('Copied to clipboard.');}catch{toast('Copy unavailable. Select the text manually.',true);}return;}const thread=event.target.closest('[data-thread]');if(thread){await openThread(thread.dataset.thread);}});
$('#logout').addEventListener('click',async()=>{try{await api('logout',{method:'POST',body:{}});}catch{}state.data=null;state.user=null;state.coach={lastQuestion:'',lastReply:'',previewReply:'',lessons:[]};state.chat={threadId:null,messages:[],hasMore:false,nextCursor:null};state.insights={settings:null,dates:[],current:null,selectedDate:''};state.pairings={};$('#ig-login-password').value='';$('#ig-login-2fa').value='';$('#wa-pair-qr').removeAttribute('src');authScreen();});
$('#refresh-overview').addEventListener('click',()=>busy($('#refresh-overview'),async()=>{await refreshStats();toast('Dashboard refreshed.');}));
$('#refresh-inbox').addEventListener('click',()=>busy($('#refresh-inbox'),loadInbox));
$('#refresh-activity').addEventListener('click',()=>busy($('#refresh-activity'),loadActivity));
$('#brief-refresh').addEventListener('click',()=>busy($('#brief-refresh'),loadBriefs));
$('#brief-generate').addEventListener('click',()=>generateBrief(false));
$('#brief-regenerate').addEventListener('click',()=>generateBrief(true));
$('#brief-date').addEventListener('change',()=>showBrief($('#brief-date').value).catch(e=>toast(e.message,true)));
$('#brief-days').addEventListener('click',e=>{const hit=e.target.closest('[data-brief-day]');if(hit)showBrief(hit.dataset.briefDay).catch(err=>toast(err.message,true));});
$('#brief-settings').addEventListener('submit',async e=>{e.preventDefault();await busy($('#brief-save-settings'),async()=>{const r=await api('insight-settings',{method:'POST',body:{timezone:$('#brief-timezone').value.trim(),enabled:$('#brief-enabled').checked,memoryEnabled:$('#brief-memory').checked}});state.data.insights=r.settings;renderInsightSettings();toast('Daily insights preferences saved.');await loadBriefs();});});
$('#brief-body').addEventListener('click',event=>{const hit=event.target.closest('[data-knowledge-gap]');if(!hit)return;const gap=state.insights.current?.report?.knowledgeGaps?.[Number(hit.dataset.knowledgeGap)];if(!gap)return;switchView('studio');const field=$('#ai-knowledge');const note=`To verify with the team (from daily report): ${gap}`;field.value=(field.value.trim()+'\n\n'+note).trim().slice(0,6500);field.focus();toast('Added a verification TODO to your unsaved knowledge draft. Confirm the facts, then click Save assistant.');});
$('#global-toggle').addEventListener('change',async e=>{const chosen=e.target.checked;$('#ai-auto').checked=chosen;const old=state.data.preferences.auto_enabled;
  const res=await savePreferences(null);if(!res && state.data.preferences.auto_enabled!==chosen){$('#global-toggle').checked=old;$('#ai-auto').checked=old;} else toast(chosen?'Global AI is ON. Individual channel and Pilot Mode restrictions still apply.':'Global AI paused — no new auto-replies.');
});
$('#ai-form').addEventListener('submit',async e=>{e.preventDefault();await savePreferences($('#ai-form button[type=submit]'));});
$('#ai-max').addEventListener('input',e=>$('#ai-max-value').textContent=e.target.value);
$('#cloudflare-form').addEventListener('submit',async e=>{e.preventDefault();if(!$('#cf-token').value.trim()){toast('To save a Cloudflare connection, paste an API token. To test existing credentials, use Test connection.',true);return;}
  const button=$('#cf-save');await busy(button,async()=>{const data=await api('cloudflare-save',{method:'POST',body:{accountId:$('#cf-account').value,model:$('#cf-model').value,token:$('#cf-token').value.trim()}});$('#cf-result').textContent=`✓ Cloudflare response: ${data.reply}\nSettings saved successfully.`;$('#cf-result').hidden=false;$('#cf-result').classList.remove('error');$('#cf-token').value='';await refreshStats();state.data.cloudflare={configured:true,accountId:$('#cf-account').value,model:$('#cf-model').value};renderAll();toast('Cloudflare connected. Real inference verified.');});
});
$('#cf-test').addEventListener('click',async()=>{const button=$('#cf-test');const body=$('#cf-token').value.trim()?{accountId:$('#cf-account').value,model:$('#cf-model').value,token:$('#cf-token').value.trim()}:{};
  $('#cf-result').hidden=false;$('#cf-result').textContent='Testing Cloudflare inference…';$('#cf-result').classList.remove('error');
  await busy(button,async()=>{const data=await api('cloudflare-test',{method:'POST',body});$('#cf-result').textContent='✓ Real response from '+data.model+':\n'+data.reply;toast('Cloudflare inference succeeded.');});
});
for(const p of ['whatsapp','instagram']){
  $(`#${p==='whatsapp'?'wa':'ig'}-mode`).addEventListener('change',()=>toggleOfficialFields(p));
  $(`#form-${p}`).addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const mode=fieldVal(form,'mode'),platform=p,providerId=fieldVal(form,'providerId'),accessToken=fieldVal(form,'accessToken'),appSecret=fieldVal(form,'appSecret'),enabled=form.querySelector('[name="enabled"]').checked;
    const existing=channel(platform);if(existing && existing.mode!==mode && !window.confirm(`Switch ${platform} from ${existing.mode==='official'?'official Meta API':'personal companion'} to ${mode==='official'?'official Meta API':'personal companion'}? Previous connection credentials for that channel will no longer be used.`))return;
    await busy(form.querySelector('button[type=submit]'),async()=>{const result=await api('channel-save',{method:'POST',body:{platform,mode,providerId,accessToken,appSecret,enabled}});if(mode==='official')showWebhook($(`#${p==='whatsapp'?'wa':'ig'}-webhook`),result.webhookUrl,result.verifyToken);toast(`${p==='whatsapp'?'WhatsApp':'Instagram'} configuration saved. ${mode==='companion'?'Start your helper; pairing will appear on this Connections page.':'Complete the Meta webhook configuration next.'}`);await refreshStats();renderSetup();await refreshPairings();});
  });
}
$('#wa-pair-refresh').addEventListener('click',()=>busy($('#wa-pair-refresh'),refreshPairings));
$('#ig-pair-refresh').addEventListener('click',()=>busy($('#ig-pair-refresh'),refreshPairings));
$('#ig-browser-login').addEventListener('submit',async event=>{
  event.preventDefault();
  const pairing=state.pairings?.instagram;
  if(!pairing?.publicKey)return toast('Start your Instagram Windows companion and wait until it says Login ready.',true);
  await busy($('#ig-login-submit'),async()=>{
    const username=$('#ig-login-username').value.trim();
    const password=$('#ig-login-password').value;
    const code=$('#ig-login-2fa').value.trim();
    if(!username||!password)return toast('Instagram username and password are required.',true);
    const encrypted=await encryptInstagramForCompanion({username,password,code},pairing.publicKey);
    $('#ig-login-password').value='';$('#ig-login-2fa').value='';
    await api('companion-ig-login',{method:'POST',body:{encrypted}});
    renderPairing('instagram',{status:'logging_in',online:true});
    toast('Encrypted login sent to your running Instagram helper. Check this page for the result.');
    await sleep(1200);await refreshPairings();
  });
});
$('#generate-bridge').addEventListener('click',async()=>busy($('#generate-bridge'),async()=>{if(!window.confirm('Generating a new companion key revokes your previous key. Continue?'))return;const data=await api('bridge-key',{method:'POST',body:{}});$('#bridge-key').textContent=data.key;$('#bridge-url').textContent=data.apiUrl;$('#bridge-reveal').hidden=false;toast('New companion key created. Save it now — it is shown only once.');}));
$('#playground-form').addEventListener('submit',async e=>{
  e.preventDefault();const text=$('#playground-message').value.trim();if(!text)return;
  const button=$('#playground-form button'), target=$('#playground-result');
  const placeholder=target.querySelector('.playground-placeholder');if(placeholder)placeholder.remove();
  target.insertAdjacentHTML('beforeend',localMessage({direction:'incoming',body:text}));target.scrollTop=target.scrollHeight;
  await busy(button,async()=>{
    const result=await testPlaygroundQuestion(text);
    state.coach.lastQuestion=text;state.coach.lastReply=result.reply;state.coach.previewReply='';
    $('#coach-context').innerHTML=`<strong>Latest customer test:</strong> ${esc(text)}<br/><strong>AI response:</strong> ${esc(result.reply)}`;
    $('#playground-message').value='';
    updateCoachButtons();coachStatus('Tell the AI what to change, preview the answer, then save a reusable lesson.','');
  });
});
for(const id of ['coach-instruction','coach-preferred'])$(`#${id}`).addEventListener('input',()=>{
  updateCoachButtons();
  if(state.coach.lastQuestion)coachStatus('Your guidance is a draft. Preview it before saving; nothing has changed for real users.','');
});
$('#coach-preview').addEventListener('click',async()=>{
  if(!state.coach.lastQuestion)return toast('Test a customer message first.',true);
  const lesson=currentLesson();if(lesson.instruction.length<8)return toast('Describe the correction in at least 8 characters.',true);
  await busy($('#coach-preview'),async()=>{
    const data=await testPlaygroundQuestion(state.coach.lastQuestion,lesson);
    state.coach.previewReply=data.reply;
    coachStatus('Preview only — your real assistant has not changed. Save the lesson if this is the behavior you want.','warn');
  });
});
$('#coach-save').addEventListener('click',async()=>{
  if(!state.coach.lastQuestion)return toast('Test a customer message first.',true);
  const lesson=currentLesson();
  await busy($('#coach-save'),async()=>{
    await api('coach-save',{method:'POST',body:lesson});
    $('#coach-instruction').value='';$('#coach-preferred').value='';state.coach.previewReply='';
    await loadLessons();coachStatus('Lesson saved! The assistant will use it in future tests and new automatic replies.','ok');
    toast('Teaching note saved and enabled.');
  });
});
$('#coach-lessons').addEventListener('click',async event=>{
  const toggle=event.target.closest('[data-lesson-toggle]');const del=event.target.closest('[data-lesson-delete]');
  if(toggle){await busy(toggle,async()=>{await api('coach-toggle',{method:'POST',body:{id:toggle.dataset.lessonToggle,enabled:toggle.dataset.enable==='true'}});await loadLessons();toast('Lesson status updated.');});}
  if(del){if(!window.confirm('Permanently delete this teaching note?'))return;
    await busy(del,async()=>{await api('coach-delete',{method:'POST',body:{id:del.dataset.lessonDelete}});await loadLessons();toast('Lesson deleted.');});}
});
$('#search-threads').addEventListener('input',renderThreadList);
$$('.filter-row .filter').forEach(button=>button.addEventListener('click',()=>{state.filter=button.dataset.platform;$$('.filter-row .filter').forEach(x=>x.classList.toggle('active',x===button));loadInbox();}));
$('#mobile-nav-trigger').addEventListener('click',()=>switchView('setup'));
load();
setInterval(()=>{if(!document.hidden && state.view==='setup' && state.user)void refreshPairings();},8000);
