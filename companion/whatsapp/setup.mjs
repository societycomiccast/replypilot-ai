import {createInterface} from 'node:readline/promises';
import {stdin as input, stdout as output} from 'node:process';
import {writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
console.log('\nReplyPilot WhatsApp Companion — one-time connection setup\n');
console.log('In your ReplyPilot website: enable WhatsApp Personal account, save, then Generate / rotate companion key.');
let apiUrl='', bridgeKey='';
if (process.stdin.isTTY) {
  const cli=createInterface({input,output});
  try {
    apiUrl=(await cli.question('Cloud API URL (https://your-site.netlify.app/api): ')).trim();
    bridgeKey=(await cli.question('Companion key (64 hexadecimal characters): ')).trim();
  } finally {cli.close();}
} else {
  // Supports piped setup for local smoke tests and noninteractive deployments.
  [apiUrl,bridgeKey] = readFileSync(0,'utf8').split(/\r?\n/).map(v=>v.trim());
}
let valid=false;
try {const url=new URL(apiUrl); valid=url.protocol==='https:'&&url.pathname==='/api'&&!url.search&&!url.hash&&!url.username&&!url.password;} catch{}
if (!valid || !/^[a-f0-9]{64}$/i.test(bridgeKey)) {
  console.error('Invalid URL or key. The URL must be https://your-site.netlify.app/api and the key must be exactly 64 hexadecimal characters.');
  process.exitCode=1;
} else {
  writeFileSync(resolve('.env'),`REPLYPILOT_API_URL=${apiUrl}\nREPLYPILOT_BRIDGE_KEY=${bridgeKey}\nPOLL_SECONDS=8\n`,{mode:0o600});
  console.log('Settings saved to .env locally. Do not share this file or add it to Git.');
  console.log('Now start START-WHATSAPP-WINDOWS.bat and scan the WhatsApp QR code.');
}
