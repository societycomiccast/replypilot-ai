"""Unofficial Instagram DM companion. Keep on a permitted Windows PC. No Meta support/approval."""
import getpass
import json
import os
import ssl
import time
import urllib.request
import urllib.parse
from datetime import datetime, timezone, timedelta
from pathlib import Path
from instagrapi import Client

HERE = Path(__file__).resolve().parent
# One shared .env for WhatsApp and Instagram lives in the extracted ZIP root.
ROOT_ENV = HERE.parent.parent / '.env'
for line in ROOT_ENV.read_text(encoding='utf-8').splitlines() if ROOT_ENV.exists() else []:
    if line.strip() and not line.strip().startswith('#') and '=' in line:
        k, v = line.split('=', 1)
        os.environ.setdefault(k.strip(), v.strip())
API = os.environ.get('REPLYPILOT_API_URL', '').rstrip('/')
KEY = os.environ.get('REPLYPILOT_BRIDGE_KEY', '').strip()
PERIOD = max(60, int(os.environ.get('IG_POLL_SECONDS', '90')))
if not API.startswith('https://') or not API.endswith('/api') or len(KEY) != 64:
    raise SystemExit('Use START-REPLYPILOT-WINDOWS.bat to configure the shared root .env first.')
AUTH = HERE / 'auth'
AUTH.mkdir(exist_ok=True)
SESSION = AUTH / 'instagram-session.json'
META = AUTH / 'meta.json'

def cloud(op, data=None, platform=None):
    url = API + '?op=' + op + ('&platform=' + platform if platform else '')
    payload = json.dumps(data).encode() if data is not None else None
    headers = {'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'}
    req = urllib.request.Request(url, data=payload, headers=headers, method='POST' if data is not None else 'GET')
    with urllib.request.urlopen(req, timeout=35) as response:
        out = json.loads(response.read().decode())
    if not out.get('ok'):
        raise RuntimeError(str(out.get('error', 'Cloud request failed')))
    return out

def read_meta():
    try: return json.loads(META.read_text(encoding='utf-8'))
    except Exception: return {'seen': {}, 'sent': {}, 'connected_at': datetime.now(timezone.utc).isoformat()}

def write_meta(data):
    META.write_text(json.dumps(data), encoding='utf-8')

client = Client()
logged = False
if SESSION.exists():
    try:
        client.load_settings(SESSION)
        client.account_info()
        logged = True
        print('Instagram existing session restored.')
    except Exception as e:
        print('Saved session expired:', type(e).__name__)
if not logged:
    print('Connect a secondary test account. Login may require a security challenge in Instagram.')
    user = input('Instagram username: ').strip()
    password = getpass.getpass('Instagram password (not saved): ')
    code = input('2FA code if required, otherwise Enter: ').strip()
    try:
        client.login(user, password, verification_code=code or '')
    except Exception as e:
        raise SystemExit('Instagram login failed. Review account security challenge: ' + type(e).__name__)
    client.dump_settings(SESSION)
    print('Instagram session saved locally. Never upload auth files.')
meta = read_meta()
if not META.exists():
    meta['connected_at'] = datetime.now(timezone.utc).isoformat()
    write_meta(meta)
self_id = str(client.user_id)
print('Instagram companion ready. Poll interval:', PERIOD, 'seconds. Unofficial login; use at your own risk.')

def receive():
    threads = client.direct_threads(amount=20, thread_message_limit=8)
    cutoff = datetime.fromisoformat(meta['connected_at'])
    seen = meta.setdefault('seen', {})
    for thread in threads:
        participants = [u for u in thread.users if str(u.pk) != self_id]
        if len(participants) != 1: continue
        for msg in reversed(thread.messages):
            message_id = str(msg.id)
            if message_id in seen or str(msg.user_id) == self_id or msg.item_type != 'text' or not (msg.text or '').strip(): continue
            when = msg.timestamp
            if not when: continue
            if when.tzinfo is None: when = when.replace(tzinfo=timezone.utc)
            if when <= cutoff or when < datetime.now(timezone.utc)-timedelta(hours=12):
                seen[message_id] = 1
                continue
            cloud('bridge-in', {'platform':'instagram','senderId':str(thread.id),'displayName':str(participants[0].username)[:100],
                'text':str(msg.text)[:3500],'externalId':message_id})
            seen[message_id] = 1
            print('[IN] Instagram message synced:', message_id[:10])
    if len(seen) > 4000:
        meta['seen'] = dict(list(seen.items())[-2000:])
    write_meta(meta)

def send_jobs():
    response = cloud('bridge-poll', platform='instagram')
    sent = meta.setdefault('sent', {})
    for job in response.get('jobs', []):
        key = job['id']
        try:
            if key not in sent:
                message = client.direct_send(job['body'], thread_ids=[int(job['sender_id'])])
                sent[key] = str(message.id or 'sent')
                write_meta(meta)
            cloud('bridge-ack', {'platform':'instagram','jobId':key,'success':True,'externalId':sent[key]})
            print('[OUT] Instagram reply delivered')
        except Exception as exc:
            print('[OUT] Delivery or acknowledgment failed:',type(exc).__name__)
            if key not in sent:
                try:cloud('bridge-ack', {'platform':'instagram','jobId':key,'success':False,'error':type(exc).__name__})
                except Exception:pass

failure_count = 0
while True:
    try:
        receive()
        send_jobs()
        failure_count = 0
    except KeyboardInterrupt:
        break
    except Exception as exc:
        failure_count += 1
        print('Companion interrupted:',type(exc).__name__, 'backing off. Check Instagram account status.')
    time.sleep(min(3600, PERIOD * (2 ** min(failure_count, 5))))
