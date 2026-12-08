import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeLesson,composeTeachingNotes,saveLesson,listLessons,activeLessons,setLessonEnabled,deleteLesson,MAX_LESSONS} from '../lib/coach.js';
import {composePrompt} from '../lib/ai.js';
const owner='00000000-0000-4000-8000-000000000001';
const someoneElse='00000000-0000-4000-8000-000000000002';
const lessonId='00000000-0000-4000-8000-000000000099';
test('lesson validator requires explicit teaching guidance and enforces lengths',()=>{
  assert.throws(()=>normalizeLesson({instruction:'hi'}),/at least 8/i);
  assert.throws(()=>normalizeLesson({instruction:'a'.repeat(451)}),/too long/i);
  assert.deepEqual(normalizeLesson({instruction:'Be more concise',exampleCustomer:' Can I perform? ',preferredReply:'Please register here.'}),{
    instruction:'Be more concise',exampleCustomer:'Can I perform?',preferredReply:'Please register here.'
  });
});
test('saved teaching notes are added to both real and preview prompt instructions with factual guardrails',()=>{
  const lesson={instruction:'Ask for preferred event date before giving registration links.',example_customer:'I want to perform',preferred_reply:'Which Saturday works for you?'};
  const msg=composePrompt({business_name:'ComicMaster',knowledge:'Saturdays at 7:30 PM',prompt:'Keep replies short'},[{direction:'incoming',body:'I want to perform'}],[lesson]);
  assert.match(msg[0].content,/Ask for preferred event date/);
  assert.match(msg[0].content,/Which Saturday works for you/);
  assert.match(msg[0].content,/Never invent booking links/);
  assert.match(composeTeachingNotes([]),/^$/);
  assert.doesNotMatch(composePrompt({business_name:'ComicMaster'},[])[0].content,/Approved response coaching notes/);
});
test('create/list/update/delete lessons use the authenticated user id in every query',async()=>{
  const calls=[];
  async function exec(sql,params){calls.push({sql,params});
    if(sql.includes('COUNT('))return [{count:0}];
    if(sql.includes('INSERT INTO'))return [{id:lessonId,instruction:params[1],enabled:true}];
    if(sql.includes('UPDATE rp_coaching_lessons'))return [{id:lessonId,enabled:params[2]}];
    if(sql.includes('DELETE FROM'))return [{id:lessonId}];
    return [];
  }
  await saveLesson(owner,{instruction:'Reply with short sentences.',exampleCustomer:'Hi'},exec);
  await listLessons(owner,exec);await activeLessons(owner,exec);
  await setLessonEnabled(owner,lessonId,false,exec);await deleteLesson(owner,lessonId,exec);
  assert.equal(calls.length,6);
  assert.ok(calls.every(c=>c.params[0]===owner && c.sql.includes('user_id')));
  assert.ok(calls.every(c=>!c.params.includes(someoneElse)));
});
test('save capacity limit rejects additional lessons instead of expanding prompt indefinitely',async()=>{
  await assert.rejects(()=>saveLesson(owner,{instruction:'Some useful coaching guidance'},async()=>[{count:MAX_LESSONS}]),/reached/);
});
test('lesson toggle/delete for another user fails and leaves their data unchanged',async()=>{
  const exec=async()=>[];
  await assert.rejects(()=>setLessonEnabled(owner,lessonId,true,exec),/not found/i);
  await assert.rejects(()=>deleteLesson(owner,lessonId,exec),/not found/i);
});
