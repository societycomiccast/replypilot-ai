/**
 * ReplyPilot Local Connection Manager v1.8
 * Browser-based control panel for optional, unofficial WhatsApp/Instagram clients.
 * Binds to loopback only. It is NOT a message gateway and is not exposed to Netlify.
 */
import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CONFIG_FILE = join(ROOT, '.env');
const UI_FILE = join(ROOT, 'local-dashboard.html');
const PORT = Number(process.env.REPLYPILOT_CONTROL_PORT || 8799);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const TOKEN = randomBytes(32).toString('hex');
const INTERNAL_TOKEN = randomBytes(32).toString('hex');
const VALID_STATES = new Set(['stopped','starting','installing','connecting','scan_qr','connected','disconnected','logged_out','error','login_required','logging_in','login_failed']);

const channels = {
  whatsapp: { process:null, phase:'stopped', session:'stopped', qrDataUrl:'', account:'', detail:'Not started', logs:[], startedAt:null, cloudStatus:'unchecked', cloudError:'' },
  instagram: { process:null, phase:'stopped', session:'stopped', qrDataUrl:'', account:'', detail:'Not started', logs:[], startedAt:null }
};
let pendingInstagramLogin = null;
let stopping = false;

function parseConfig() {
  let raw=''; try { raw=readFileSync(CONFIG_FILE,'utf8'); } catch {return {apiUrl:'',key:''};}
  const config={};
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#') || !line.includes('=')) continue;
    const p=line.indexOf('='); config[line.slice(0,p).trim()]=line.slice(p+1).trim();
  }
  return {apiUrl:config.REPLYPILOT_API_URL||'',key:config.REPLYPILOT_BRIDGE_KEY||''};
}
function validateConfig(apiUrl,key) {
  if(!/^[0-9a-f]{64}$/i.test(String(key||''))) return 'Companion key must contain exactly 64 hexadecimal characters.';
  try {
    const u=new URL(apiUrl);
    if(u.protocol!=='https:'||!u.hostname||u.username||u.password||u.port||u.search||u.hash||u.pathname!=='/api') throw Error();
  } catch {return 'Cloud API URL must be https://YOUR-SITE.netlify.app/api (no extra path or token).';}
  return null;
}
function publicStatus() {
  const c=parseConfig();
  const info={};
  for(const [name,ch] of Object.entries(channels)) {
    info[name]={phase:ch.phase,session:ch.session,detail:ch.detail,account:ch.account,qrDataUrl:ch.session==='scan_qr'?ch.qrDataUrl:'',running:!!ch.process,logs:ch.logs.slice(-24),startedAt:ch.startedAt,cloudStatus:ch.cloudStatus,cloudError:ch.cloudError};
  }
  return {ok:true,configured:!validateConfig(c.apiUrl,c.key),apiUrl:c.apiUrl,channels:info,controllerVersion:'1.8.0'};
}
function cleaned(text){
  const secret=parseConfig().key;
  return String(text||'').replaceAll(secret||'\0\0\0','[redacted-key]').replace(/(password|token|secret|authorization)([=: ]+)\S+/gi,'$1$2[redacted]').slice(0,320);
}
function log(name,message){
  const ch=channels[name]; if(!ch)return;
  const lines=cleaned(message).split(/\r?\n/).filter(Boolean);
  for(const line of lines) ch.logs.push(`${new Date().toLocaleTimeString()} ${line}`);
  if(ch.logs.length>150)ch.logs.splice(0,ch.logs.length-150);
}
function emit(name, status,extra={}) {
  if (!channels[name]||!VALID_STATES.has(status)) return;
  const ch=channels[name]; ch.session=status;
  ch.detail=cleaned(extra.error || ({connected:'Connected to account',scan_qr:'Scan the QR with WhatsApp Linked Devices',login_required:'Enter Instagram login details below',login_failed:'Login failed; verify details and any challenge in Instagram',connecting:'Connecting to messaging platform',disconnected:'Connection interrupted',logged_out:'Account logged out; reconnect required',error:'Connector reported an error'}[status]||''));
  if(status==='scan_qr' && /^data:image\/png;base64,[A-Za-z0-9+/=]{100,95000}$/.test(String(extra.qrDataUrl||''))) ch.qrDataUrl=extra.qrDataUrl;
  if(status!=='scan_qr') ch.qrDataUrl='';
  if(extra.account)ch.account=cleaned(extra.account).slice(0,100);
  if(['ok','error'].includes(extra.cloudStatus)) {ch.cloudStatus=extra.cloudStatus;ch.cloudError=extra.cloudStatus==='error'?cleaned(extra.cloudMessage||'The cloud channel may not be enabled.'):'';}
  log(name,`${status}${ch.detail?': '+ch.detail:''}`);
}
function json(res,data,code=200) {
  const body=JSON.stringify(data);
  res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-length':Buffer.byteLength(body)}); res.end(body);
}
function failure(res,message,code=400){json(res,{ok:false,error:message},code);}
async function body(req,max=12000) {
  let size=0; const chunks=[];
  for await (const chunk of req){size+=chunk.length;if(size>max) throw Error('Request too large.');chunks.push(chunk);}
  const raw=Buffer.concat(chunks).toString('utf8');
  try{return JSON.parse(raw||'{}');}catch{throw Error('Invalid JSON.');}
}
function originOkay(req) {
  const host=req.headers.host||'';
  if(host!==`127.0.0.1:${PORT}` && host!==`localhost:${PORT}`) return false;
  const origin=req.headers.origin;
  if(origin && origin!==ORIGIN && origin!==`http://localhost:${PORT}`) return false;
  return true;
}
function sameSecret(given,expected) {
  const a=Buffer.from(String(given||''));const b=Buffer.from(expected);
  return a.length===b.length && timingSafeEqual(a,b);
}
function spawnLogged(channel,command,args,options={}) {
  const {cwd=ROOT,onFinish=()=>{},label=command} = options;
  log(channel,`Starting ${label}...`);
  const proc=spawn(command,args,{cwd,env:{...process.env,REPLYPILOT_LOCAL_STATUS_URL:`${ORIGIN}/_event`,REPLYPILOT_LOCAL_COMMAND_URL:`${ORIGIN}/_command`,REPLYPILOT_LOCAL_STATUS_TOKEN:INTERNAL_TOKEN},stdio:['ignore','pipe','pipe'],windowsHide:true,...(options.shell?{shell:true}:{})});
  channels[channel].process=proc;
  let partial='';
  function onData(buf){partial+=buf.toString('utf8');const lines=partial.split(/\r?\n/);partial=lines.pop()||'';for(const line of lines)log(channel,line);}
  proc.stdout?.on('data',onData);proc.stderr?.on('data',onData);
  proc.on('error',e=>{log(channel,`Unable to start ${label}: ${e.code||e.message}`);channels[channel].phase='error';channels[channel].detail=e.code||'Could not start';});
  proc.on('close',code=>{
    if(partial)log(channel,partial);
    const ch=channels[channel];if(ch.process===proc)ch.process=null;
    onFinish(code);
  });
  return proc;
}
function installedPython() {
  for(const [executable,prefix] of process.platform==='win32'?[['py',['-3']],['python',[]]]:[['python3',[]],['python',[]]]) {
    try{
      const result=spawnSync(executable,[...prefix,'-c','import sys; print(sys.version_info.major, sys.version_info.minor)'],{encoding:'utf8',timeout:5000,windowsHide:true});
      const [major,minor]=String(result.stdout||'').trim().split(' ').map(Number);
      if(result.status===0 && (major>3||(major===3&&minor>=11)))return {executable,prefix};
    }catch{}
  }
  return null;
}
function checkRuntime(channel){
  if(channel==='whatsapp')return {ok:Number(process.versions.node.split('.')[0])>=22,message:`Node.js ${process.versions.node} (requires 22+)`};
  const python=installedPython();return {ok:!!python,message:python?`Python 3.11+ detected (${python.executable})`:'Python 3.11+ not found. Install Python with venv support.'};
}
function startWhatsApp(){
  const channel='whatsapp',ch=channels[channel];
  const folder=join(ROOT,'integrations','whatsapp');
  const run=()=>{
    ch.phase='running';ch.session='connecting';ch.detail='Starting WhatsApp connection';
    spawnLogged(channel,process.execPath,['index.mjs'],{cwd:folder,label:'WhatsApp connector',onFinish:code=>{
      if(!ch.process){ch.phase=code===0?'stopped':'error';ch.session=code===0?'stopped':'error';ch.detail=code===0?'Stopped':'WhatsApp process exited. Check logs.';}
    }});
  };
  if(existsSync(join(folder,'node_modules'))) {run();return;}
  ch.phase='installing';ch.detail='Installing WhatsApp Node dependencies for the first time';
  const isWin=process.platform==='win32';
  const command=isWin?(process.env.ComSpec||'cmd.exe'):'npm';
  const args=isWin?['/d','/s','/c','npm install --no-audit --no-fund']:['install','--no-audit','--no-fund'];
  spawnLogged(channel,command,args,{cwd:folder,label:'WhatsApp dependencies',onFinish:code=>{
    if(code===0){ch.process=null;run();}
    else {ch.phase='error';ch.session='error';ch.detail='npm install failed. Check the log and Internet access.';}
  }});
}
function startInstagram(){
  const channel='instagram',ch=channels[channel];
  const folder=join(ROOT,'integrations','instagram');
  const py=installedPython();
  if(!py){ch.phase='error';ch.detail='Python 3.11+ unavailable';return;}
  const venv=process.platform==='win32'?join(folder,'.venv','Scripts','python.exe'):join(folder,'.venv','bin','python');
  const marker=join(folder,'.venv','.replypilot-ready');
  const run=()=>{
    ch.phase='running';ch.session='connecting';ch.detail='Waiting for Instagram login';
    spawnLogged(channel,venv,['index.py'],{cwd:folder,label:'Instagram connector',onFinish:code=>{
      if(!ch.process){ch.phase=code===0?'stopped':'error';ch.session=code===0?'stopped':'error';ch.detail=code===0?'Stopped':'Instagram process exited. Check logs.';}
    }});
  };
  const install=()=>{
    if(existsSync(marker))return run();
    ch.phase='installing';ch.detail='Installing Python Instagram dependencies';
    spawnLogged(channel,venv,['-m','pip','install','-r','requirements.txt'],{cwd:folder,label:'Instagram dependencies',onFinish:code=>{
      if(code!==0){ch.phase='error';ch.session='error';ch.detail='pip installation failed. Check logs.';return;}
      mkdirSync(dirname(marker),{recursive:true});writeFileSync(marker,'ok');ch.process=null;run();
    }});
  };
  if(existsSync(venv)){install();return;}
  ch.phase='installing';ch.detail='Creating private Python environment';
  spawnLogged(channel,py.executable,[...py.prefix,'-m','venv',join(folder,'.venv')],{cwd:folder,label:'Python virtual environment',onFinish:code=>{
    if(code===0){ch.process=null;install();}
    else {ch.phase='error';ch.session='error';ch.detail='Unable to create Python virtual environment.';}
  }});
}
function startChannel(name){
  const config=parseConfig();const error=validateConfig(config.apiUrl,config.key);
  if(error)return error;
  const ch=channels[name];
  if(!ch)return 'Unknown messaging channel.';
  if(ch.process)return null;
  const check=checkRuntime(name);
  if(!check.ok)return check.message;
  ch.phase='starting';ch.session='connecting';ch.detail='Starting';ch.startedAt=new Date().toISOString();ch.cloudStatus='unchecked';ch.cloudError='';
  if(name==='whatsapp')startWhatsApp();else startInstagram();
  return null;
}
function stopChannel(name){
  const ch=channels[name];if(!ch)return;
  pendingInstagramLogin=null;
  const proc=ch.process;ch.process=null;ch.phase='stopped';ch.session='stopped';ch.qrDataUrl='';ch.detail='Stopped by user';ch.cloudStatus='unchecked';ch.cloudError='';
  if(!proc)return;
  const pid=proc.pid;
  if(process.platform==='win32' && Number.isSafeInteger(pid)){
    spawn('taskkill',['/PID',String(pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
  }else {try{proc.kill('SIGTERM');}catch{}}
  log(name,'Connector stopped locally');
  const c=parseConfig();
  if(!validateConfig(c.apiUrl,c.key)){
    fetch(c.apiUrl+'?op=bridge-status',{method:'POST',headers:{authorization:'Bearer '+c.key,'content-type':'application/json'},body:JSON.stringify({platform:name,status:'disconnected'}),signal:AbortSignal.timeout(4000)}).catch(()=>{});
  }
}
function openBrowser(){
  if(process.env.REPLYPILOT_SKIP_BROWSER==='1')return;
  try {
    if(process.platform==='win32'){
      const child=spawn(process.env.ComSpec||'cmd.exe',['/c','start','',ORIGIN],{windowsHide:true,stdio:'ignore',detached:true});child.unref();
    }else if(process.platform==='darwin')spawn('open',[ORIGIN],{stdio:'ignore',detached:true}).unref();
  }catch{}
}
function shutdown(){
  if(stopping)return;stopping=true;
  for(const name of Object.keys(channels))stopChannel(name);
  server.close(()=>process.exit(0));
  setTimeout(()=>process.exit(0),2000).unref();
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('x-frame-options','DENY');
  res.setHeader('referrer-policy','no-referrer');
  res.setHeader('x-content-type-options','nosniff');
  res.setHeader('access-control-allow-origin','');
  if(!originOkay(req))return failure(res,'Local access only.',403);
  const url=new URL(req.url||'/',ORIGIN);
  if(url.pathname==='/' && req.method==='GET'){
    const content=readFileSync(UI_FILE,'utf8').replaceAll('__REPLYPILOT_CONTROL_TOKEN__',TOKEN);
    res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});return res.end(content);
  }
  if(!sameSecret(req.headers['x-replypilot-control-token'],TOKEN) && !sameSecret(req.headers['x-replypilot-local-token'],INTERNAL_TOKEN))return failure(res,'Invalid local access token.',403);
  if(req.method==='GET' && url.pathname==='/api/status')return json(res,publicStatus());
  if(req.method==='GET' && url.pathname==='/api/requirements')return json(res,{ok:true,whatsapp:checkRuntime('whatsapp'),instagram:checkRuntime('instagram')});
  if(req.method==='GET' && url.pathname==='/api/cloud-health'){
    const c=parseConfig();if(validateConfig(c.apiUrl,c.key))return failure(res,'Save your cloud connection first.',409);
    try{
      const health=await fetch(c.apiUrl+'?op=health',{signal:AbortSignal.timeout(8000)});
      const out=await health.json();
      return json(res,{ok:health.ok&&out.ok===true,reachable:health.ok,configured:out.configured||{},note:'Reachable does not mean the channel or companion key is authorized.'},health.ok?200:502);
    }catch{return failure(res,'Could not reach your Netlify API. Check the URL and Internet connection.',502);}
  }
  if(req.method==='GET' && url.pathname==='/_command'){
    if(!sameSecret(req.headers['x-replypilot-local-token'],INTERNAL_TOKEN))return failure(res,'Not authorized.',403);
    if(url.searchParams.get('platform')!=='instagram')return failure(res,'Invalid platform.');
    const value=pendingInstagramLogin&&pendingInstagramLogin.expiresAt>Date.now()?pendingInstagramLogin.data:null;
    pendingInstagramLogin=null;
    return json(res,{ok:true,command:value});
  }
  if(req.method!=='POST')return failure(res,'Not found.',404);
  try {
    const data=await body(req,url.pathname==='/_event'?130000:15000);
    if(url.pathname==='/_event'){
      if(!sameSecret(req.headers['x-replypilot-local-token'],INTERNAL_TOKEN))return failure(res,'Not authorized.',403);
      if(!['whatsapp','instagram'].includes(data.platform)||!VALID_STATES.has(data.status))return failure(res,'Invalid connector status.');
      emit(data.platform,data.status,data);return json(res,{ok:true});
    }
    if(!sameSecret(req.headers['x-replypilot-control-token'],TOKEN))return failure(res,'Not authorized.',403);
    if(url.pathname==='/api/config'){
      const apiUrl=String(data.apiUrl||'').trim().replace(/\/$/,'');
      const existing=parseConfig();const key=String(data.key||'').trim()||existing.key;
      const error=validateConfig(apiUrl,key);if(error)return failure(res,error);
      if(Object.values(channels).some(ch=>ch.process))return failure(res,'Stop all active connectors before changing the cloud settings.',409);
      const tmp=CONFIG_FILE+'.tmp';writeFileSync(tmp,`REPLYPILOT_API_URL=${apiUrl}\nREPLYPILOT_BRIDGE_KEY=${key}\nPOLL_SECONDS=8\nIG_POLL_SECONDS=90\n`,{mode:0o600});renameSync(tmp,CONFIG_FILE);
      return json(res,{ok:true,message:'Cloud connection saved locally. The key is hidden after saving.'});
    }
    if(url.pathname==='/api/start'){
      const names=data.platform==='both'?['whatsapp','instagram']:[data.platform];if(names.some(x=>!channels[x]))return failure(res,'Select WhatsApp, Instagram or Both.');
      const errors=names.map(n=>({channel:n,error:startChannel(n)})).filter(x=>x.error);
      return errors.length?json(res,{ok:false,error:errors.map(x=>x.channel+': '+x.error).join('; ')},400):json(res,{ok:true});
    }
    if(url.pathname==='/api/stop'){
      const names=data.platform==='both'?['whatsapp','instagram']:[data.platform];if(names.some(x=>!channels[x]))return failure(res,'Invalid channel.');
      for(const name of names)stopChannel(name);return json(res,{ok:true});
    }
    if(url.pathname==='/api/instagram/login'){
      const ch=channels.instagram;
      if(!ch.process||ch.phase!=='running')return failure(res,'Start Instagram companion before signing in.',409);
      if(ch.session==='connected')return failure(res,'Instagram is already connected; stop and reconfigure to change accounts.',409);
      const username=String(data.username||'').trim(),password=String(data.password||''),code=String(data.code||'').trim();
      if(username.length<1||username.length>150||password.length<1||password.length>500||code.length>20)return failure(res,'Enter valid Instagram login details.');
      pendingInstagramLogin={data:{username,password,code},expiresAt:Date.now()+90000};
      ch.session='logging_in';ch.detail='Login queued locally; waiting for Instagram helper';log('instagram','Instagram login queued on this PC (credentials never logged or sent to Netlify).');
      return json(res,{ok:true,message:'Instagram login passed securely to the local helper.'});
    }
    return failure(res,'Not found.',404);
  } catch(err) {return failure(res,cleaned(err.message||'Invalid request.'));}
});
server.on('error',err=>{console.error('Local dashboard failed:',err.code||err.message);process.exitCode=1;});
server.listen(PORT,'127.0.0.1',()=>{
  console.log(`\nReplyPilot Windows Local Connection Manager v1.8\nOpen ${ORIGIN}\nUse the dashboard to configure Cloud, start WhatsApp/Instagram, scan QR and log in.\nKeep this window open for messaging. Press Ctrl+C to stop.\n`);
  openBrowser();
});
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
