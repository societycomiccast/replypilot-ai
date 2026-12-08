import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync, copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const base = new URL('../', import.meta.url);
const read = (relative) => readFileSync(new URL(relative, base), 'utf8');
const html = read('public/index.html');
const script = read('public/app.js');
const schema = read('lib/db.js');
const bundle = 'ReplyPilot-Windows-All-in-One.zip';

function listZipFiles(buffer) {
  const end = buffer.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
  assert.ok(end >= 0, 'ZIP end of central directory is missing');
  const count = buffer.readUInt16LE(end + 10);
  let p = buffer.readUInt32LE(end + 16);
  const filenames = [];
  for (let i = 0; i < count; i++) {
    assert.equal(buffer.readUInt32LE(p), 0x02014b50, 'malformed central-directory header');
    const nameLength = buffer.readUInt16LE(p + 28);
    const extraLength = buffer.readUInt16LE(p + 30);
    const commentLength = buffer.readUInt16LE(p + 32);
    filenames.push(buffer.subarray(p + 46, p + 46 + nameLength).toString('utf8'));
    p += 46 + nameLength + extraLength + commentLength;
  }
  return filenames;
}

test('personal WhatsApp and Instagram remain defaults; official Meta APIs are explicitly optional', () => {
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

test('website offers exactly one all-in-one ZIP, not two separate channel ZIPs', () => {
  assert.ok(html.includes(`href="/downloads/${bundle}"`));
  assert.equal((html.match(/href="\/downloads\/[^\"]+\.zip"/g)||[]).length,1);
  assert.ok(html.includes('WhatsApp only'));
  assert.ok(html.includes('Instagram only'));
  assert.ok(html.includes('Both together'));
  assert.ok(html.includes('id="wa-companion"'));
  assert.ok(html.includes('id="ig-companion"'));
  assert.deepEqual(readdirSync(new URL('public/downloads/',base)).filter(s=>s.endsWith('.zip')),[bundle]);
  const api = read('api/index.js');
  assert.match(api, /const providerId=mode==='official'\?/);
  assert.match(api, /if\(mode==='official' && !\/\^\\d/);
  assert.match(api, /if\(mode==='official'&&\(!tokenCipher\|\|!secretCipher\)\)/);
});

test('the shipped ZIP includes both integrations, a single Windows launcher and no customer secrets', () => {
  const filename = new URL(`public/downloads/${bundle}`,base);
  assert.ok(existsSync(filename));
  const names = listZipFiles(readFileSync(filename));
  const root = 'ReplyPilot-Windows-Companion/';
  for (const expected of [
    'START-REPLYPILOT-WINDOWS.bat',
    'control-center.mjs', 'local-dashboard.html',
    'README-START-HERE.txt',
    'tools/SETUP-CONNECTION.bat',
    'tools/setup.mjs', 'tools/setup.py',
    'tools/RUN-WHATSAPP.bat', 'tools/RUN-INSTAGRAM.bat',
    'integrations/whatsapp/index.mjs', 'integrations/whatsapp/package.json',
    'integrations/instagram/index.py', 'integrations/instagram/requirements.txt',
  ]) assert.ok(names.includes(root + expected),`${expected} not included in the single ZIP`);
  for (const name of names) assert.doesNotMatch(name,/(?:^|\/)(?:\.env|auth|node_modules|\.venv|__pycache__)(?:\/|$)/, `Sensitive file packaged: ${name}`);
  assert.ok(!names.some(x=>x.includes('Meta-Access-Token')));
});

test('Windows launcher starts local browser control center and avoids cmd nested-parenthesis bug', () => {
  const launcher = read('companion/unified-windows/START-REPLYPILOT-WINDOWS.bat');
  assert.match(launcher,/node "%~dp0control-center\.mjs"/);
  assert.doesNotMatch(launcher,/choice \/C 123450/);
  assert.match(read('companion/unified-windows/local-dashboard.html'),/Connect your accounts/);
  assert.match(read('companion/unified-windows/local-dashboard.html'),/Start WhatsApp/);
  assert.match(read('companion/unified-windows/local-dashboard.html'),/Start Instagram/);
  assert.match(read('companion/unified-windows/local-dashboard.html'),/Start both/);
  const wa = read('companion/unified-windows/tools/RUN-WHATSAPP.bat');
  const ig = read('companion/unified-windows/tools/RUN-INSTAGRAM.bat');
  assert.doesNotMatch(wa,/\(first run only\)/);
  assert.doesNotMatch(ig,/\(first run only\)/);
});

test('the two integration processes read the same root .env and keep session directories separate', () => {
  const wa = read('companion/unified-windows/integrations/whatsapp/index.mjs');
  const ig = read('companion/unified-windows/integrations/instagram/index.py');
  assert.match(wa,/process\.loadEnvFile\?\.\(join\(helperDir, '\.\.', '\.\.', '\.env'\)\)/);
  assert.match(wa,/const dir=join\(helperDir,'auth'\)/);
  assert.match(ig,/ROOT_ENV = HERE\.parent\.parent \/ '\.env'/);
  assert.match(ig,/AUTH = HERE \/ 'auth'/);
  for (const content of [wa,ig]) assert.match(content,/bridge-poll/);
});

test('one-time Node setup writes a shared URL and key, never requires Meta credentials', () => {
  const dir=mkdtempSync(join(tmpdir(),'replypilot-unified-'));
  try {
    mkdirSync(join(dir,'tools'));
    copyFileSync(new URL('companion/unified-windows/tools/setup.mjs',base),join(dir,'tools','setup.mjs'));
    const key='c'.repeat(64);
    const res=spawnSync('node',[join(dir,'tools','setup.mjs')],{cwd:dir,input:`https://example.netlify.app/api\n${key}\n`,encoding:'utf8',timeout:10000});
    assert.equal(res.status,0,res.stderr||res.stdout);
    const env=readFileSync(join(dir,'.env'),'utf8');
    assert.ok(env.includes('REPLYPILOT_API_URL=https://example.netlify.app/api'));
    assert.ok(env.includes('REPLYPILOT_BRIDGE_KEY='+key));
    assert.ok(env.includes('IG_POLL_SECONDS=90'));
    assert.ok(env.includes('POLL_SECONDS=8'));
    assert.ok(!env.includes('META_'));
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('Node setup rejects malformed cloud URLs and incorrect companion secrets', () => {
  const dir=mkdtempSync(join(tmpdir(),'replypilot-unified-'));
  try {
    mkdirSync(join(dir,'tools'));
    copyFileSync(new URL('companion/unified-windows/tools/setup.mjs',base),join(dir,'tools','setup.mjs'));
    const res=spawnSync('node',[join(dir,'tools','setup.mjs')],{cwd:dir,input:`http://example.netlify.app/api\nwrong-key\n`,encoding:'utf8',timeout:10000});
    assert.notEqual(res.status,0);
    assert.ok(!existsSync(join(dir,'.env')));
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('Python-only Instagram setup can write identical shared .env without Node', () => {
  const dir=mkdtempSync(join(tmpdir(),'replypilot-unified-'));
  try {
    mkdirSync(join(dir,'tools'));
    copyFileSync(new URL('companion/unified-windows/tools/setup.py',base),join(dir,'tools','setup.py'));
    const key='d'.repeat(64);
    const res=spawnSync('python3',[join(dir,'tools','setup.py')],{cwd:dir,input:`https://example.netlify.app/api\n${key}\n`,encoding:'utf8',timeout:10000});
    assert.equal(res.status,0,res.stderr||res.stdout);
    const env=readFileSync(join(dir,'.env'),'utf8');
    assert.ok(env.includes('REPLYPILOT_BRIDGE_KEY='+key));
    assert.ok(env.includes('IG_POLL_SECONDS=90'));
    assert.ok(env.includes('POLL_SECONDS=8'));
    assert.ok(!env.includes('META_'));
  } finally {rmSync(dir,{recursive:true,force:true});}
});
