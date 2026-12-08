import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_MODEL,extractAnswer,invokeCloudflare,composePrompt} from '../lib/ai.js';

const account='a'.repeat(32);
const token='cf-my-test-token-not-real';
test('Cloudflare REST call uses user account/token and chat messages',async()=>{
  let called=false;
  const text=await invokeCloudflare({accountId:account,token,model:DEFAULT_MODEL,messages:[{role:'user',content:'Hello'}]},async(url,options)=>{
    called=true;assert.ok(url.includes(`/accounts/${account}/ai/run/${DEFAULT_MODEL}`));
    assert.equal(options.headers.Authorization,`Bearer ${token}`);
    const parsed=JSON.parse(options.body);assert.equal(parsed.messages[0].content,'Hello');
    return {ok:true,json:async()=>({success:true,result:{response:'Hi!'}})};
  });
  assert.ok(called);assert.equal(text,'Hi!');
});
test('Cloudflare accepts OpenAI-style response and refuses empty output',()=>{
  assert.equal(extractAnswer({result:{choices:[{message:{content:'  Welcome  '}}]}}),'Welcome');
  assert.throws(()=>extractAnswer({result:{}}),/no text/i);
});
test('Cloudflare reports API errors instead of false success',async()=>{
  await assert.rejects(()=>invokeCloudflare({accountId:account,token,model:DEFAULT_MODEL,messages:[]},async()=>({ok:false,status:401,json:async()=>({success:false,errors:[{message:'invalid token'}]})})),/invalid token/i);
});
test('Cloudflare denies unknown models and invalid IDs',async()=>{
  await assert.rejects(()=>invokeCloudflare({accountId:account,token,model:'some-user-controlled-url',messages:[]}),/supported Cloudflare model/);
  await assert.rejects(()=>invokeCloudflare({accountId:'invalid',token,model:DEFAULT_MODEL,messages:[]}),/Invalid Cloudflare Account ID/);
});
test('prompt grounds answers in business knowledge',()=>{
  const messages=composePrompt({business_name:'ComicCast',knowledge:'Saturday show is 7:30 PM',prompt:'Keep it short',tone:'Friendly & concise'},[{direction:'incoming',body:'When?'}]);
  assert.match(messages[0].content,/7:30 PM/);assert.equal(messages.at(-1).role,'user');
});


test('Gemma disables reasoning to reserve short reply tokens for user-facing text', async()=>{
  let requestBody;
  const mock=async(_url,options)=>{
    requestBody=JSON.parse(options.body);
    return new Response(JSON.stringify({success:true,result:{choices:[{message:{content:'Hello!'}}]}}),{status:200});
  };
  const answer=await invokeCloudflare({accountId:'a'.repeat(32),token:'secret-token-long',model:'@cf/google/gemma-4-26b-a4b-it',maxTokens:80,messages:[{role:'user',content:'Hello'}]},mock);
  assert.equal(answer,'Hello!');
  assert.equal(requestBody.chat_template_kwargs.enable_thinking,false);
});
