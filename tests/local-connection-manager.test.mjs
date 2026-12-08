import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';

const source = new URL('../companion/unified-windows/', import.meta.url);
async function openPort(){
  return await new Promise((resolve,reject)=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});server.on('error',reject);});
}
async function waitFor(url){
  for(let i=0;i<45;i++){
    try {const r=await fetch(url);if(r.status===200)return await r.text();}catch{}
    await new Promise(r=>setTimeout(r,90));
  }
  throw Error('Local control center did not start in test environment');
}

test('local connection manager is a working loopback UI with guarded APIs and no secrets leaked', async()=>{
  const root=mkdtempSync(join(tmpdir(),'replypilot-local-v18-'));
  const port=await openPort(),base=`http://127.0.0.1:${port}`;
  mkdirSync(join(root,'integrations','whatsapp'),{recursive:true});mkdirSync(join(root,'integrations','instagram'),{recursive:true});
  copyFileSync(new URL('control-center.mjs',source),join(root,'control-center.mjs'));
  copyFileSync(new URL('local-dashboard.html',source),join(root,'local-dashboard.html'));
  const child=spawn(process.execPath,[join(root,'control-center.mjs')],{cwd:root,env:{...process.env,REPLYPILOT_SKIP_BROWSER:'1',REPLYPILOT_CONTROL_PORT:String(port)},stdio:'ignore'});
  try {
    const html=await waitFor(base+'/');
    assert.match(html,/Connect your accounts/);
    assert.match(html,/Start WhatsApp/);
    assert.match(html,/Start Instagram/);
    assert.match(html,/Start both/);
    assert.match(html,/Linked Devices/);
    assert.match(html,/type="password"/);
    const token=html.match(/name="replypilot-local-token" content="([0-9a-f]{64})"/)[1];
    const headers={'x-replypilot-control-token':token,'content-type':'application/json'};
    let r=await fetch(base+'/api/status'); assert.equal(r.status,403);
    r=await fetch(base+'/api/status',{headers});assert.equal(r.status,200);
    let state=await r.json();assert.equal(state.configured,false);assert.equal(state.channels.whatsapp.session,'stopped');
    r=await fetch(base+'/api/status',{headers:{...headers,Origin:'https://untrusted.example'}});assert.equal(r.status,403);
    r=await fetch(base+'/api/config',{method:'POST',headers,body:JSON.stringify({apiUrl:'http://example.netlify.app/api',key:'bad'})});assert.equal(r.status,400);
    r=await fetch(base+'/api/start',{method:'POST',headers,body:JSON.stringify({platform:'whatsapp'})});assert.equal(r.status,400);
    const key='c'.repeat(64);
    r=await fetch(base+'/api/config',{method:'POST',headers,body:JSON.stringify({apiUrl:'https://demo.netlify.app/api',key})});assert.equal(r.status,200);
    const env=readFileSync(join(root,'.env'),'utf8');assert.match(env,/REPLYPILOT_API_URL=https:\/\/demo.netlify.app\/api/);
    assert.match(env,new RegExp(key));
    r=await fetch(base+'/api/status',{headers});state=await r.json(); assert.equal(state.configured,true);assert.equal(state.apiUrl,'https://demo.netlify.app/api');assert.ok(!JSON.stringify(state).includes(key),'secret must not be exposed in status response');
    r=await fetch(base+'/api/instagram/login',{method:'POST',headers,body:JSON.stringify({username:'test',password:'test'})});assert.equal(r.status,409);
    r=await fetch(base+'/_event',{method:'POST',headers,body:JSON.stringify({platform:'whatsapp',status:'connected'})});assert.equal(r.status,403);
    r=await fetch(base+'/api/stop',{method:'POST',headers,body:JSON.stringify({platform:'both'})});assert.equal(r.status,200);
  }finally{
    child.kill('SIGTERM');
    await new Promise(resolve=>child.once('exit',resolve));
    rmSync(root,{recursive:true,force:true});
  }
});
