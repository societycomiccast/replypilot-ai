/**
 * Netlify publish normalization for the v1.8 local browser Windows Connection Manager.
 * Old GitHub repos may retain the two v1.5 channel ZIPs after a browser upload.
 * Remove only those known legacy artifacts before the test and publish steps.
 * Never change actual application code, settings, or customer data.
 */
import { existsSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, join } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const downloadsDir = join(publicDir, 'downloads');
const expected = 'ReplyPilot-Windows-All-in-One.zip';
const legacy = [ 'ReplyPilot-WhatsApp-Windows.zip', 'ReplyPilot-Instagram-Windows.zip' ];

for (const name of legacy) {
  const path = join(downloadsDir, name);
  if (existsSync(path)) {
    unlinkSync(path);
    console.log(`Removed legacy download: public/downloads/${name}`);
  }
}
const available = readdirSync(downloadsDir).filter(n => n.toLowerCase().endsWith('.zip'));
if (available.length !== 1 || available[0] !== expected) {
  throw new Error(`Expected exactly public/downloads/${expected}. Found: ${available.join(', ') || '(none)'}. Upload the v1.8 public/downloads folder at your GitHub repository root.`);
}
const html = readFileSync(join(publicDir, 'index.html'), 'utf8');
const hrefs = [...html.matchAll(/href\s*=\s*["']([^"']+\.zip)["']/gi)].map(match => match[1]);
const correct = `/downloads/${expected}`;
if (hrefs.length !== 1 || hrefs[0] !== correct || !html.includes('Both together')) {
  throw new Error(`Your GitHub repository is still using an old public/index.html. Found download links: ${JSON.stringify(hrefs)}. Replace public/index.html with the v1.8 copy so only ${correct} is linked. Do not delete or edit tests.`);
}
console.log(`Netlify publish verified: one Windows helper (${expected}), no legacy ZIPs.`);
