"""Unofficial Instagram DM companion. Keep on a permitted Windows PC. No Meta support/approval."""
import base64
import json
import os
import time
import urllib.request
import urllib.parse
from datetime import datetime, timezone, timedelta
from pathlib import Path
from instagrapi import Client
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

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
LOCAL_EVENT = os.environ.get('REPLYPILOT_LOCAL_STATUS_URL', '')
LOCAL_COMMAND = os.environ.get('REPLYPILOT_LOCAL_COMMAND_URL', '')
LOCAL_TOKEN = os.environ.get('REPLYPILOT_LOCAL_STATUS_TOKEN', '')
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

# Login credentials are encrypted to this companion in the user's browser.
# The cloud stores only a 90-second encrypted envelope and cannot decrypt it.
PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PUBLIC_PEM = PRIVATE_KEY.public_key().public_bytes(
    serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
).decode('ascii')

def local_call(url, payload=None):
    if not url or not LOCAL_TOKEN:
        return None
    headers = {'x-replypilot-local-token':LOCAL_TOKEN, 'Content-Type':'application/json'}
    data = json.dumps(payload).encode('utf-8') if payload is not None else None
    request = urllib.request.Request(url, data=data, headers=headers, method='POST' if payload is not None else 'GET')
    with urllib.request.urlopen(request, timeout=3) as response:
        return json.loads(response.read().decode('utf-8'))

def publish_pairing(status, account='', error=''):
    payload = {'platform':'instagram','status':status,'account':account[:100],'error':error[:100]}
    # Live Windows status is independent of the Netlify API's connection state.
    try:
        local_call(LOCAL_EVENT,payload)
    except Exception as exc:
        print('[LOCAL] Connection Manager update failed:',type(exc).__name__)
    try:
        if status != 'connected':
            payload['publicKey'] = PUBLIC_PEM
        cloud('bridge-status', payload)
        try:
            local_call(LOCAL_EVENT, {'platform':'instagram','status':status,'cloudStatus':'ok'})
        except Exception: pass
    except Exception as exc:
        try:
            local_call(LOCAL_EVENT, {'platform':'instagram','status':status,'cloudStatus':'error',
                                     'cloudMessage':'Netlify rejected status update; check channel enabled and companion key'})
        except Exception: pass
        print('[PAIRING] Cloud status update failed; enable Personal Instagram:',type(exc).__name__)

def next_login_request():
    # Local input takes priority. Password never travels through Netlify.
    if LOCAL_COMMAND and LOCAL_TOKEN:
        try:
            data = local_call(LOCAL_COMMAND + '?platform=instagram')
            if data and data.get('command'):
                login = data['command']
                return str(login.get('username','')).strip(), str(login.get('password','')), str(login.get('code','')).strip()
        except Exception as exc:
            print('[LOCAL] Waiting for local connection manager:',type(exc).__name__)
    # Optional compatibility with v1.7 cloud-page encrypted login requests.
    try:
        cloud_command = cloud('bridge-auth-next', platform='instagram').get('command')
        if cloud_command:
            return decrypt_browser_command(cloud_command)
    except Exception as exc:
        print('[CLOUD] Login fallback unavailable; check the Personal Instagram channel:',type(exc).__name__)
    return None

def decode_b64(value):
    return base64.urlsafe_b64decode(value + '=' * ((-len(value)) % 4))

def decrypt_browser_command(command):
    wrapped = decode_b64(command['wrappedKey'])
    iv = decode_b64(command['iv'])
    ciphertext = decode_b64(command['ciphertext'])
    key = PRIVATE_KEY.decrypt(wrapped,padding.OAEP(mgf=padding.MGF1(algorithm=hashes.SHA256()),algorithm=hashes.SHA256(),label=None))
    data = json.loads(AESGCM(key).decrypt(iv, ciphertext, None).decode('utf-8'))
    username = str(data.get('username','')).strip()
    password = str(data.get('password',''))
    code = str(data.get('code','')).strip()
    if not (1 <= len(username) <= 150 and 1 <= len(password) <= 500 and len(code) <= 20):
        raise ValueError('Invalid login form')
    return username, password, code

client = Client()
logged = False
account_label = ''
if SESSION.exists():
    try:
        client.load_settings(SESSION)
        client.account_info()
        logged = True
        account_label = str(client.username or 'Instagram linked')[:100]
        print('Instagram existing session restored.')
    except Exception as exc:
        print('Instagram session needs reauthentication:',type(exc).__name__)
if not logged:
    print('Open the LOCAL Connection Manager to sign in to Instagram (127.0.0.1).')
    print('Instagram may challenge automated access. Use a secondary account for testing.')
    publish_pairing('login_required')
else:
    publish_pairing('connected',account_label)

meta = read_meta()
if not META.exists():
    meta['connected_at'] = datetime.now(timezone.utc).isoformat()
    write_meta(meta)
print('Instagram companion running. Poll interval:', PERIOD, 'seconds. Unofficial login; use at your own risk.')

def receive():
    threads = client.direct_threads(amount=20, thread_message_limit=8)
    cutoff = datetime.fromisoformat(meta['connected_at'])
    seen = meta.setdefault('seen', {})
    for thread in threads:
        participants = [u for u in thread.users if str(u.pk) != str(client.user_id)]
        if len(participants) != 1: continue
        for msg in reversed(thread.messages):
            message_id = str(msg.id)
            if message_id in seen or str(msg.user_id) == str(client.user_id) or msg.item_type != 'text' or not (msg.text or '').strip(): continue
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
last_pairing = 0.0
while True:
    try:
        if not logged:
            if time.monotonic() - last_pairing > 25:
                publish_pairing('login_required')
                last_pairing = time.monotonic()
            login_request = next_login_request()
            if login_request:
                publish_pairing('logging_in')
                try:
                    user, password, code = login_request
                    client = Client()
                    client.login(user, password, verification_code=code or '')
                    client.dump_settings(SESSION)
                    logged = True
                    account_label = str(client.username or user)[:100]
                    if not META.exists():
                        meta['connected_at'] = datetime.now(timezone.utc).isoformat()
                        write_meta(meta)
                    print('Instagram authenticated locally. Dashboard shows connection status.')
                    publish_pairing('connected',account_label)
                    last_pairing = time.monotonic()
                except Exception as exc:
                    # Only exception type is transmitted, never username, password, code or raw error text.
                    print('Instagram login attempt did not succeed:',type(exc).__name__)
                    publish_pairing('login_failed',error=type(exc).__name__)
                    last_pairing = time.monotonic()
            time.sleep(4)
            continue
        if time.monotonic() - last_pairing > 25:
            publish_pairing('connected',account_label)
            last_pairing = time.monotonic()
        receive()
        send_jobs()
        failure_count = 0
        time.sleep(PERIOD)
    except KeyboardInterrupt:
        break
    except Exception as exc:
        failure_count += 1
        print('Companion interrupted:',type(exc).__name__, 'backing off. Check Instagram account status.')
        publish_pairing('error',error=type(exc).__name__)
        time.sleep(min(3600, PERIOD * (2 ** min(failure_count, 5))))
