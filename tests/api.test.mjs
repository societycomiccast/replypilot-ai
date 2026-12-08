import test from 'node:test';
import assert from 'node:assert/strict';
import {GET} from '../api/index.js';

test('public health reports missing configuration without pretending connected',async()=>{
  delete process.env.DATABASE_URL;delete process.env.ENCRYPTION_KEY;
  const res=await GET(new Request('https://replypilot.example/api?op=health'));
  assert.equal(res.status,200);
  const data=await res.json();assert.equal(data.ok,true);
  assert.equal(data.configured.database,false);assert.equal(data.configured.encryption,false);
});
test('unconfigured backend refuses registration rather than creating ephemeral data',async()=>{
  const res=await GET(new Request('https://replypilot.example/api?op=bootstrap'));
  assert.equal(res.status,503);
  const data=await res.json();assert.match(data.error,/deployment setup incomplete/i);
});
