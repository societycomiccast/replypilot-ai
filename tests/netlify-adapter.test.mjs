import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import handler, {config as apiConfig} from '../netlify/functions/api.mjs';
import dailyBrief, {config as briefConfig} from '../netlify/functions/daily-brief.mjs';

test('Netlify adapter exposes the existing /api endpoint and returns health', async () => {
  assert.equal(apiConfig.path, '/api');
  const res = await handler(new Request('https://replypilot.example/api?op=health'));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  const payload = await res.json();
  assert.equal(payload.name, 'ReplyPilot Cloud');
  assert.equal(payload.version, '1.5.0');
  assert.equal(typeof payload.configured?.database, 'boolean');
});

test('Netlify adapter does not accept unsupported HTTP methods', async () => {
  const res = await handler(new Request('https://replypilot.example/api?op=health', {method:'PUT'}));
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, POST');
});

test('Scheduled Daily Brief uses UTC cron with safe config check', async () => {
  assert.equal(briefConfig.schedule, '30 18 * * *');
  const oldDatabase = process.env.DATABASE_URL;
  const oldKey = process.env.ENCRYPTION_KEY;
  try {
    delete process.env.DATABASE_URL;
    delete process.env.ENCRYPTION_KEY;
    assert.equal(await dailyBrief(), undefined);
  } finally {
    if(oldDatabase === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL=oldDatabase;
    if(oldKey === undefined) delete process.env.ENCRYPTION_KEY; else process.env.ENCRYPTION_KEY=oldKey;
  }
});

test('Netlify deploy includes Admin Portal as a protected API client', async () => {
  const admin = await readFile(new URL('../public/admin.html', import.meta.url),'utf8');
  const js = await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
  assert.match(admin,/Admin Portal|ADMIN CONSOLE/);
  assert.match(js,/admin-/);
  assert.ok((await stat(new URL('../public/admin.css',import.meta.url))).size>1000);
  const config = await readFile(new URL('../netlify.toml',import.meta.url),'utf8');
  assert.match(config,/publish\s*=\s*"public"/);
  assert.match(config,/directory\s*=\s*"netlify\/functions"/);
});
