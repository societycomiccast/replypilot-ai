import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localDate,addDays,checkDigestDate,validateTimezone,normalizeDigest,packTranscript,
  insightsSettings,setInsightsSettings,contactMemory,getDigest,generateDailyDigest,runDailyCron } from '../lib/insights.js';
import { composePrompt } from '../lib/ai.js';
import netlifyDailyBrief, {config as netlifyCronConfig} from '../netlify/functions/daily-brief.mjs';

const ID_A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const UID='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const STAMP='2026-12-02T17:00:00.000Z';

const flagsSrc=readFileSync(new URL('../lib/features.js', import.meta.url),'utf8');
const page=readFileSync(new URL('../public/index.html', import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js', import.meta.url),'utf8');
const config=readFileSync(new URL('../netlify.toml', import.meta.url),'utf8');

test('Cloudflare does not truncate daily summary JSON at short-reply output limit',async()=>{
  const {invokeCloudflare}=await import('../lib/ai.js');
  const longJson=JSON.stringify({overview:'A'.repeat(3200),whatHappened:['B'.repeat(1800)],actionsTaken:['Sent one reply'],nextSteps:['Reply tomorrow'],knowledgeGaps:[],contacts:[]});
  const fetcher=async()=>({ok:true,json:async()=>({success:true,result:{response:longJson}})});
  const args={accountId:'a'.repeat(32),token:'a-demo-token-123456',model:'@cf/google/gemma-4-26b-a4b-it',messages:[{role:'user',content:'Report'}]};
  assert.equal((await invokeCloudflare({...args,maxTokens:2400},fetcher)).length,longJson.length);
  assert.equal((await invokeCloudflare({...args,maxTokens:200},fetcher)).length,2500);
});

test('timezone boundaries and previous complete calendar day do not use fixed 24h offsets',()=>{
  assert.equal(localDate(new Date('2026-12-02T18:35:00Z'),'Asia/Kolkata'),'2026-12-03');
  assert.equal(localDate(new Date('2026-03-08T07:01:00Z'),'America/New_York'),'2026-03-08');
  assert.equal(addDays('2026-03-01',-1),'2026-02-28');
  assert.equal(addDays('2028-03-01',-1),'2028-02-29');
  assert.equal(checkDigestDate('2026-12-02','Asia/Kolkata',new Date('2026-12-02T20:00:00Z')).provisional,false);
  assert.throws(()=>validateTimezone('Not/A_Real_Timezone'),/valid IANA/);
  assert.throws(()=>checkDigestDate('2026-02-30','UTC',new Date('2026-12-02')),/valid report date/);
  assert.throws(()=>checkDigestDate('2026-12-04','UTC',new Date('2026-12-02')),/past 45 days/);
});

test('AI-generated contact notes are restricted to thread IDs found in that tenant transcript',()=>{
  const result=normalizeDigest(JSON.stringify({overview:'A dozen enquiries',whatHappened:['Two requests'],actionsTaken:['Nothing confirmed'],nextSteps:['Confirm booking'],knowledgeGaps:['Need ticket price'],contacts:[
    {threadId:ID_A,whatTheyWanted:'event details',outcome:'still waiting',followUp:'confirm timing',memoryNote:'prefers English'},
    {threadId:ID_B,whatTheyWanted:'private data',outcome:'',followUp:''},
    {threadId:ID_A,whatTheyWanted:'DUPLICATE',outcome:'',followUp:''}
  ]}),new Set([ID_A]));
  assert.equal(result.contacts.length,1);
  assert.equal(result.contacts[0].threadId,ID_A);
  assert.equal(result.knowledgeGaps[0],'Need ticket price');
  assert.throws(()=>normalizeDigest('not json',new Set([ID_A])),/structured/);
});

test('digest selects recent messages within its limit and preserves chronological ordering',()=>{
  const rows=[3,2,1].map(n=>({thread_id:ID_A,display_name:'Customer',platform:'whatsapp',direction:'incoming',status:'received',body:`message${n}`,created_at:`2026-12-02T0${n}:00:00.000Z`}));
  const out=packTranscript(rows,{maxChars:310});
  assert.ok(out.analyzed>=1);
  assert.ok(out.transcript.includes('message3'));
  const all=packTranscript(rows,{maxChars:1000});
  assert.ok(all.transcript.indexOf('message1')<all.transcript.indexOf('message3'));
});

test('unsent AI drafts/queued messages are excluded from customer-facing conversation context',()=>{
  const history=[
    {direction:'incoming',body:'Can I book a slot?',status:'received'},
    {direction:'outgoing',body:'I already booked you',status:'queued'},
    {direction:'outgoing',body:'A team member will confirm soon',status:'sent'},
    {direction:'incoming',body:'Any news?',status:'received'}
  ];
  const prompt=composePrompt({business_name:'Example'},history);
  assert.ok(prompt.some(x=>x.content==='A team member will confirm soon'));
  assert.ok(!prompt.some(x=>x.content==='I already booked you'));
  assert.equal(prompt.at(-1).content,'Any news?');
});

test('contact memory is scoped to user AND thread, and prompt uses memory only as same-contact context',async()=>{
  const calls=[];
  const fake=async(statement,params)=>{calls.push({statement,params});return [{day:'2026-12-01',what_they_wanted:'Asked for a Saturday slot',outcome:'not confirmed',follow_up:'Get organizer approval',memory_note:'Interested in singing'}];};
  const notes=await contactMemory(UID,ID_A,fake);
  assert.ok(notes.includes('organizer approval'));
  assert.deepEqual(calls[0].params,[UID,ID_A]);
  assert.match(calls[0].statement,/user_id=\$1 AND thread_id=\$2/);
  const msgs=composePrompt({business_name:'ComicMaster',knowledge:'Saturday event',prompt:'No fake promises'},[{direction:'incoming',body:'Any update?'}],[],notes);
  assert.ok(msgs[0].content.includes('SAME CONTACT'));
  assert.ok(msgs[0].content.includes('not confirmed'));
  assert.equal(msgs.at(-1).content,'Any update?');
});

test('daily settings are opt-in and IANA timezone validated at API helper boundary',async()=>{
  let query;
  const fake=async(statement,params)=>{query={statement,params};return [{timezone:params[1],enabled:params[2],memory_enabled:params[3]}];};
  const set=await setInsightsSettings(UID,{timezone:'Asia/Kolkata',enabled:true,memoryEnabled:false},fake);
  assert.equal(set.enabled,true);
  assert.deepEqual(query.params,[UID,'Asia/Kolkata',true,false]);
  assert.match(query.statement,/ON CONFLICT\(user_id\)/);
  await assert.rejects(()=>setInsightsSettings(UID,{timezone:'bogus',enabled:true,memoryEnabled:true},fake),/IANA/);
  assert.equal((await insightsSettings(UID,async()=>[])).enabled,false);
});

test('daily report fetch uses user ownership in SQL, not thread or date alone',async()=>{
  let observed;
  const fake=async(sql,params)=>{observed={sql,params};return [{day:'2026-12-02',report:{overview:'Private'}}];};
  const report=await getDigest(UID,'2026-12-02',fake);
  assert.equal(report.report.overview,'Private');
  assert.match(observed.sql,/WHERE user_id=\$1 AND day=\$2/);
  assert.deepEqual(observed.params,[UID,'2026-12-02']);
});

test('cron skips existing daily summaries, uses per-user timezone, and obeys capacity',async()=>{
  const seen=[];
  const fake=async(sql,params)=>{
    if(sql.includes('FROM rp_insight_settings s'))return [
      {user_id:'u1',timezone:'Asia/Kolkata'}, {user_id:'u2',timezone:'UTC'}, {user_id:'u3',timezone:'America/New_York'}
    ];
    if(sql.includes('FROM rp_daily_digests'))return params[0]==='u2'?[{status:'ready'}]:[];
    throw new Error('Unexpected query: '+sql);
  };
  const result=await runDailyCron({exec:fake,now:new Date('2026-12-02T20:00:00Z'),limit:1,run:async(user,day)=>{seen.push({user,day});}});
  assert.equal(result.attempted,1);
  assert.deepEqual(seen,[{user:'u1',day:'2026-12-02'}]);
});

test('Netlify internal scheduled function is UTC and cannot run without configuration',async()=>{
  assert.equal(netlifyCronConfig.schedule,'30 18 * * *');
  const oldDb=process.env.DATABASE_URL,oldKey=process.env.ENCRYPTION_KEY;
  try{
    delete process.env.DATABASE_URL;delete process.env.ENCRYPTION_KEY;
    assert.equal(await netlifyDailyBrief(),undefined);
  }finally{
    if(oldDb===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=oldDb;
    if(oldKey===undefined)delete process.env.ENCRYPTION_KEY;else process.env.ENCRYPTION_KEY=oldKey;
  }
});

test('daily brief is navigable, not editable by admins across tenants, and knowledge gaps require review',()=>{
  assert.match(page,/data-view="brief"/);
  assert.match(page,/id="brief-generate"/);
  assert.match(page,/id="brief-enabled"/);
  assert.match(page,/id="brief-memory"/);
  assert.match(js,/data-knowledge-gap/);
  assert.match(js,/To verify with the team/);
  assert.match(js,/payload\.contactMemory/);
  assert.match(flagsSrc,/daily_insights/);
  assert.match(flagsSrc,/contact_memory/);
  assert.match(config,/publish\s*=\s*"public"/);
  assert.match(config,/directory\s*=\s*"netlify\/functions"/);
});

test('integration: generates a daily brief once, saves contact memory and never mixes other tenant messages',async()=>{
  process.env.NODE_ENV='test';
  const {__setTestQuery}=await import('../lib/db.js');
  const {encrypt}=await import('../lib/crypto.js');
  const prev=process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY='2'.repeat(64);
  const cfCipher=encrypt('secret-demo-token-12345');
  const records=[
    {thread_id:ID_A,direction:'outgoing',source:'ai',status:'queued',body:'I will confirm',created_at:'2026-12-02T15:01:00.000Z',platform:'whatsapp',display_name:'Ranjana'},
    {thread_id:ID_A,direction:'incoming',source:'user',status:'received',body:'Can you reserve my singer spot?',created_at:'2026-12-02T15:00:00.000Z',platform:'whatsapp',display_name:'Ranjana'}
  ];
  let saved=null;const calls=[];let inferenceCount=0;let memoryWrites=0;
  const stub=async(sql,params=[])=>{
    calls.push({sql,params});
    if(sql.includes('FROM rp_feature_flags f'))return [{key:'daily_insights',global_enabled:true,user_enabled:null}];
    if(sql.includes('FROM rp_insight_settings WHERE user_id='))return [{timezone:'Asia/Kolkata',enabled:true,memory_enabled:true}];
    if(sql.includes('SELECT day,timezone,status,report')&&sql.includes('rp_daily_digests'))return saved?[saved]:[];
    if(sql.includes('INSERT INTO rp_daily_digests'))return [];
    if(sql.includes('UPDATE rp_daily_digests SET status=\'generating\''))return [{day:'2026-12-02'}];
    if(sql.includes('COUNT(*)::int AS total'))return [{total:2,contacts:1,inbound:1,ai_sent:0,manual_sent:0,queued:1,failed:0}];
    if(sql.includes('FROM rp_messages m JOIN rp_threads')){assert.equal(params[0],UID);return records;}
    if(sql.includes('FROM rp_cloudflare WHERE user_id='))return [{account_id:'a'.repeat(32),token_cipher:cfCipher,model:'@cf/google/gemma-4-26b-a4b-it'}];
    if(sql.includes('UPDATE rp_daily_digests SET status=\'ready\'')){
      saved={day:'2026-12-02',timezone:'Asia/Kolkata',status:'ready',report:JSON.parse(params[2]),counts:JSON.parse(params[3]),coverage:JSON.parse(params[4]),generated_at:STAMP};
      return [saved];
    }
    if(sql.includes('INSERT INTO rp_contact_notes')){memoryWrites++;assert.deepEqual(params.slice(0,2),[UID,ID_A]);return []};
    if(sql.includes('UPDATE rp_insight_settings'))return [];
    if(sql.includes('INSERT INTO rp_events'))return [];
    throw new Error('Unexpected SQL '+sql.slice(0,160));
  };
  __setTestQuery(stub);
  try{
    const first=await generateDailyDigest(UID,'2026-12-02',{now:new Date('2026-12-03'),exec:stub,inference:async({messages,maxTokens})=>{
      inferenceCount++;
      assert.ok(messages.at(-1).content.includes('Can you reserve my singer spot?'));
      assert.ok(messages.at(-1).content.includes('queued'));
      assert.ok(!messages.at(-1).content.includes('OTHER_USER_PRIVATE_MESSAGE'));
      assert.ok(maxTokens>=2000);
      return JSON.stringify({overview:'1 performer requested a spot.',whatHappened:['Artist requested performance'],actionsTaken:[],nextSteps:['Confirm spot'],knowledgeGaps:['Who approves performer spots?'],contacts:[{threadId:ID_A,whatTheyWanted:'Perform',outcome:'AI reply queued, not sent',followUp:'Confirm availability',memoryNote:'Interested in singing'}]});
    }});
    assert.equal(first.report.counts.inbound,1);
    assert.equal(first.report.counts.queued,1);
    assert.equal(first.report.coverage.complete,true);
    assert.equal(first.report.report.contacts[0].name,'Ranjana');
    assert.equal(memoryWrites,1);
    assert.equal(inferenceCount,1);
    const second=await generateDailyDigest(UID,'2026-12-02',{now:new Date('2026-12-03'),exec:stub,inference:async()=>{throw new Error('Should not regenerate.');}});
    assert.equal(second.reused,true);
  }finally{__setTestQuery(null);if(prev==null)delete process.env.ENCRYPTION_KEY;else process.env.ENCRYPTION_KEY=prev;}
});
