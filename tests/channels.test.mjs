import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {parseMetaMessages,verifyMetaSignature,sendOfficial} from '../lib/channels.js';
import {encrypt} from '../lib/crypto.js';
process.env.ENCRYPTION_KEY='b'.repeat(64);
test('Meta webhook signature verified against raw bytes',()=>{
  const data='{"object":"instagram"}';const secret='abcdefg';
  const sig='sha256='+createHmac('sha256',secret).update(data).digest('hex');
  assert.equal(verifyMetaSignature(data,sig,secret),true);
  assert.equal(verifyMetaSignature(data+'x',sig,secret),false);
  assert.equal(verifyMetaSignature(data,'sha256=bad',secret),false);
});
test('WhatsApp webhook extracts text for matching phone number ID only',()=>{
  const body={object:'whatsapp_business_account',entry:[{changes:[{value:{metadata:{phone_number_id:'123456789'},contacts:[{wa_id:'9000',profile:{name:'Customer'}}],messages:[{id:'wamid.1',from:'9000',type:'text',text:{body:'Hello'}},{id:'file',from:'9000',type:'image'}]}}]}]};
  const output=parseMetaMessages(body,'whatsapp','123456789');
  assert.equal(output.length,1);assert.equal(output[0].text,'Hello');assert.equal(output[0].displayName,'Customer');
  assert.equal(parseMetaMessages(body,'whatsapp','other').length,0);
});
test('Instagram ignores echoes and mismatched account IDs',()=>{
  const body={object:'instagram',entry:[{id:'999999',messaging:[{sender:{id:'123'},message:{mid:'m1',text:'Hello'}},{sender:{id:'123'},message:{mid:'m2',text:'reply',is_echo:true}}]}]};
  assert.equal(parseMetaMessages(body,'instagram','999999').length,1);
  assert.equal(parseMetaMessages(body,'instagram','nope').length,0);
});
test('Official Instagram delivery uses encrypted token and API endpoint',async()=>{
  let called=false;
  const channel={platform:'instagram',provider_id:'123456',token_cipher:encrypt('server-token')};
  const remote=await sendOfficial(channel,'98765','Hello there',async(url,opts)=>{
    called=true;assert.match(url,/graph.instagram.com/);assert.equal(opts.headers.Authorization,'Bearer server-token');
    assert.deepEqual(JSON.parse(opts.body).recipient,{id:'98765'});
    return {ok:true,json:async()=>({message_id:'mid_1'})};
  });
  assert.equal(remote,'mid_1');assert.ok(called);
});
test('Official delivery does not report success for Meta API error',async()=>{
  const ch={platform:'whatsapp',provider_id:'123456',token_cipher:encrypt('server-token')};
  await assert.rejects(()=>sendOfficial(ch,'444','hello',async()=>({ok:false,status:403,json:async()=>({error:{message:'permission denied'}})})),/permission denied/);
});
