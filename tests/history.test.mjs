import test from 'node:test';
import assert from 'node:assert/strict';
import {HISTORY_PAGE_SIZE,encodeHistoryCursor,decodeHistoryCursor,getMessagePage} from '../lib/history.js';

const u='00000000-0000-4000-8000-000000000001';
const t='00000000-0000-4000-8000-000000000002';
const messages=Array.from({length:147},(_,i)=>({
  id:`00000000-0000-4000-8001-${String(i+1).padStart(12,'0')}`,
  body:`message ${i+1}`,created_at:new Date(Date.UTC(2026,11,2,9,0,0)+i*1000).toISOString(),
  source:'user',direction:'incoming',status:'received'
}));
function fakeExec(sql,params){
  assert.match(sql,/WHERE user_id=\$1 AND thread_id=\$2/);
  assert.match(sql,/ORDER BY created_at DESC,id DESC/);
  assert.equal(params[0],u);assert.equal(params[1],t);
  assert.equal(params[4],HISTORY_PAGE_SIZE+1);
  const [,,time,id]=params;
  return messages.filter(m=>!time||(m.created_at<time || (m.created_at===time&&m.id<id)))
    .sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id)).slice(0,params[4]);
}
test('cursor encoding round-trips, validates UUID/timestamp and rejects malicious content',()=>{
  const cursor=encodeHistoryCursor(messages[4]);
  assert.deepEqual(decodeHistoryCursor(cursor),{createdAt:messages[4].created_at,id:messages[4].id});
  assert.equal(decodeHistoryCursor(''),null);
  for(const bad of ['%%','long-string-that-is-not-base64','A'.repeat(200)])assert.throws(()=>decodeHistoryCursor(bad),/history cursor/i);
});
test('147 messages load in three ascending chronological pages with no duplicates or lost records',async()=>{
  const first=await getMessagePage(u,t,null,fakeExec);
  assert.equal(first.messages.length,60);assert.equal(first.messages[0].body,'message 88');assert.equal(first.messages.at(-1).body,'message 147');
  assert.equal(first.hasMore,true);assert.ok(first.nextCursor);
  const second=await getMessagePage(u,t,first.nextCursor,fakeExec);
  assert.equal(second.messages.length,60);assert.equal(second.messages[0].body,'message 28');assert.equal(second.messages.at(-1).body,'message 87');
  const third=await getMessagePage(u,t,second.nextCursor,fakeExec);
  assert.equal(third.messages.length,27);assert.equal(third.hasMore,false);assert.equal(third.nextCursor,null);
  const combined=[...third.messages,...second.messages,...first.messages];
  assert.deepEqual(combined.map(m=>m.id),messages.map(m=>m.id));
  assert.equal(new Set(combined.map(m=>m.id)).size,147);
});
test('page boundary with same timestamps relies on UUID tie-breaker',async()=>{
  const tied=[...messages.slice(0,70)].map(m=>({...m,created_at:messages[0].created_at}));
  const exec=async(_sql,p)=>tied.filter(m=>!p[2]||(m.created_at<p[2]||(m.created_at===p[2] && m.id<p[3])))
    .sort((a,b)=>b.id.localeCompare(a.id)).slice(0,p[4]);
  const page1=await getMessagePage(u,t,null,exec);
  const page2=await getMessagePage(u,t,page1.nextCursor,exec);
  assert.equal(new Set([...page1.messages,...page2.messages].map(m=>m.id)).size,70);
});
