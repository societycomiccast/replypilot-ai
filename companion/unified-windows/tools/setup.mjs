import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const destination = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
console.log('\nReplyPilot unified companion - ONE setup for WhatsApp and Instagram\n');
console.log('Get the URL and 64-character key from Connections & setup on your live ReplyPilot website.');
let apiUrl = '', bridgeKey = '';
if (process.stdin.isTTY) {
  const cli = createInterface({ input, output });
  try {
    apiUrl = (await cli.question('Cloud API URL (https://your-site.netlify.app/api): ')).trim();
    bridgeKey = (await cli.question('Companion key (64 hexadecimal characters): ')).trim();
  } finally { cli.close(); }
} else {
  [apiUrl, bridgeKey] = readFileSync(0, 'utf8').split(/\r?\n/).map(x => x.trim());
}
let valid = false;
try {
  const u = new URL(apiUrl);
  valid = u.protocol === 'https:' && u.hostname && u.pathname === '/api' && !u.search && !u.hash && !u.username && !u.password && !u.port;
} catch { /* handled below */ }
if (!valid || !/^[a-f0-9]{64}$/i.test(bridgeKey)) {
  console.error('Invalid values. Require an HTTPS cloud URL ending in /api and a 64-character hexadecimal companion key.');
  process.exit(1);
}
writeFileSync(destination, `REPLYPILOT_API_URL=${apiUrl}\nREPLYPILOT_BRIDGE_KEY=${bridgeKey}\nPOLL_SECONDS=8\nIG_POLL_SECONDS=90\n`, { mode: 0o600 });
console.log('Saved one shared .env file for BOTH channels. Never share this file.');
console.log('Return to the launcher and start WhatsApp, Instagram, or Both.');
