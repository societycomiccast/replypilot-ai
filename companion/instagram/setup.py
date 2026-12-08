"""Configure an Instagram companion locally. Credentials stay on this device."""
from pathlib import Path
from urllib.parse import urlparse
import re

print("\nReplyPilot Instagram Companion — one-time connection setup\n")
print("In your ReplyPilot website: enable Instagram Personal account, save, then Generate / rotate companion key.")
cloud_url = input('Cloud API URL (https://your-site.netlify.app/api): ').strip()
bridge_key = input('Companion key (64 hexadecimal characters): ').strip()
parsed = urlparse(cloud_url)
valid_url = parsed.scheme == 'https' and bool(parsed.netloc) and parsed.path == '/api' and not parsed.query and not parsed.fragment and not parsed.username and not parsed.password
if not valid_url or not re.fullmatch(r'[0-9a-fA-F]{64}', bridge_key):
    raise SystemExit('Invalid URL or key. The URL must be https://your-site.netlify.app/api and the key must have 64 hexadecimal characters.')
(Path(__file__).resolve().parent / '.env').write_text(
    'REPLYPILOT_API_URL=' + cloud_url + '\nREPLYPILOT_BRIDGE_KEY=' + bridge_key + '\nIG_POLL_SECONDS=90\n',
    encoding='utf-8',
)
print('Settings saved to .env locally. Never share this file.')
print('Now start START-INSTAGRAM-WINDOWS.bat to log in locally.')
