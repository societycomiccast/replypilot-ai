"""First-run setup for the combined Windows helper (Python fallback)."""
from pathlib import Path
from urllib.parse import urlparse
import re

DESTINATION = Path(__file__).resolve().parent.parent / '.env'
print('\nReplyPilot unified companion - ONE setup for WhatsApp and Instagram\n')
print('Copy values from Connections & setup on your deployed ReplyPilot website.')
api_url = input('Cloud API URL (https://your-site.netlify.app/api): ').strip()
bridge_key = input('Companion key (64 hexadecimal characters): ').strip()
p = urlparse(api_url)
valid = (p.scheme == 'https' and bool(p.hostname) and not p.port and p.path == '/api' and
         not p.query and not p.fragment and not p.username and not p.password and
         bool(re.fullmatch(r'[A-Za-z0-9.-]+', p.hostname)))
if not valid or not re.fullmatch(r'[a-fA-F0-9]{64}', bridge_key):
    raise SystemExit('Invalid values. Require an HTTPS URL ending in /api and a 64-character hexadecimal companion key.')
DESTINATION.write_text('REPLYPILOT_API_URL=' + api_url + '\nREPLYPILOT_BRIDGE_KEY=' + bridge_key +
                       '\nPOLL_SECONDS=8\nIG_POLL_SECONDS=90\n', encoding='utf-8')
print('Saved one shared .env file for BOTH channels. Never share this file.')
print('Return to launcher and choose WhatsApp, Instagram, or Both.')
