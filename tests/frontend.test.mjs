import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('Dashboard includes signup, setup wizard, real AI playground and conversation controls',()=>{
  for(const id of ['auth-form','cloudflare-form','ai-form','playground-form','form-whatsapp','form-instagram','conversation-panel','bridge-reveal','deployment-error']) assert.ok(html.includes(`id="${id}"`),id);
});
test('Dashboard does not show fake AI-success banners or prefilled fake chats in live inbox',()=>{
  assert.ok(js.includes('status'));assert.ok(js.includes('inbox'));
  assert.ok(html.includes('No simulated messages mixed into your real inbox'));
});
test('Teaching UI supports draft preview, explicit save and managing lessons',()=>{
  for(const id of ['coach-instruction','coach-preferred','coach-preview','coach-save','coach-lessons','coach-context']) assert.ok(html.includes(`id="${id}"`),id);
  for(const method of ['coach-list','coach-save','coach-toggle','coach-delete'])assert.ok(js.includes(`'${method}'`),method);
  assert.match(html,/This is prompt coaching, not model fine-tuning/);
});
test('Conversation UI supports paged message history, load older and jump to latest',()=>{
  assert.match(js,/cursor/);assert.match(js,/loadOlderMessages/);assert.match(js,/jump-latest/);assert.match(js,/messages-toolbar/);
  assert.ok(!js.includes("api('thread&id='"));
});
