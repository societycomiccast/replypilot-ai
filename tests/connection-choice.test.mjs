import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const base = new URL('../', import.meta.url);
const read = (relative) => readFileSync(new URL(relative, base), 'utf8');
const html = read('public/index.html');
const script = read('public/app.js');
const schema = read('lib/db.js');

test('personal WhatsApp and Instagram are default selections; official Meta APIs remain explicitly optional', () => {
  for (const platform of ['wa', 'ig']) {
    const match = html.match(new RegExp(`<select id="${platform}-mode" name="mode">([\\s\\S]*?)<\\/select>`));
    assert.ok(match, `${platform} selector missing`);
    assert.match(match[1], /^<option value="companion">/);
    assert.match(match[1], /<option value="official">Official Meta API \(optional\)<\/option>/);
  }
  assert.match(schema, /mode text NOT NULL DEFAULT 'companion'/);
  assert.match(script, /form\.querySelector\('\.official-fields'\)\.hidden=!isOfficial/);
  assert.match(script, /form\.querySelector\('\.companion-fields'\)\.hidden=isOfficial/);
});

test('both helpers are downloadable from deployed static assets and no Meta API required to configure companion mode', () => {
  for (const [platform,label] of [['WhatsApp','wa'],['Instagram','ig']]) {
    const name=`ReplyPilot-${platform}-Windows.zip`;
    assert.ok(existsSync(new URL(`public/downloads/${name}`,base)), `${name} not present`);
    assert.ok(html.includes(`href="/downloads/${name}"`));
    assert.ok(html.includes(`id="${label}-companion"`));
  }
  const api = read('api/index.js');
  assert.match(api, /const providerId=mode==='official'\?/);
  assert.match(api, /if\(mode==='official' && !\/\^\\d/);
  assert.match(api, /if\(mode==='official'&&\(!tokenCipher\|\|!secretCipher\)\)/);
});

test('WhatsApp helper setup saves URL/key locally without ever requiring Meta credentials', () => {
  const root=mkdtempSync(join(tmpdir(),'replypilot-setup-'));
  try {
    const key='c'.repeat(64);
    const url=new URL('companion/whatsapp/setup.mjs',base).pathname;
    const res=spawnSync('node',[url],{cwd:root,input:`https://example.netlify.app/api\n${key}\n`,encoding:'utf8',timeout:10000});
    assert.equal(res.status,0,res.stderr||res.stdout);
    const env=readFileSync(join(root,'.env'),'utf8');
    assert.ok(env.includes('REPLYPILOT_API_URL=https://example.netlify.app/api'));
    assert.ok(env.includes('REPLYPILOT_BRIDGE_KEY='+key));
    assert.ok(!env.includes('META_'));
  } finally {rmSync(root,{recursive:true,force:true});}
});

test('Instagram helper setup saves URL/key locally without ever requiring Meta credentials', () => {
  const root=mkdtempSync(join(tmpdir(),'replypilot-setup-'));
  try {
    const key='d'.repeat(64);
    const pythonPath=join(root,'setup.py');
    copyFileSync(new URL('companion/instagram/setup.py',base),pythonPath);
    const res=spawnSync('python',[pythonPath],{cwd:root,input:`https://example.netlify.app/api\n${key}\n`,encoding:'utf8',timeout:10000});
    assert.equal(res.status,0,res.stderr||res.stdout);
    const env=readFileSync(join(root,'.env'),'utf8');
    assert.ok(env.includes('REPLYPILOT_API_URL=https://example.netlify.app/api'));
    assert.ok(env.includes('REPLYPILOT_BRIDGE_KEY='+key));
    assert.ok(!env.includes('META_'));

  } finally {rmSync(root,{recursive:true,force:true});}
});
