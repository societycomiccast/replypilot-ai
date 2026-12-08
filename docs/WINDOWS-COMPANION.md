# Windows companion setup — no Docker

Use this only for existing personal WhatsApp/Instagram accounts **when you accept that the account connection runs on your Windows PC**. The Cloudflare AI and ReplyPilot dashboard remain hosted in the cloud. Your PC must be on and connected to the internet for automatic delivery.

> Unofficial clients can violate platform terms and result in temporary blocks, forced logout or account suspension. Test only with a spare account first. Do not install on a managed work PC if your organization prohibits unofficial client software.

## 1. Create your cloud workspace and key

1. Sign in to the deployed ReplyPilot Netlify app.
2. In **Connections & setup**, choose **Personal account (companion)** for WhatsApp and/or Instagram and check **Enable this channel**. Save.
3. Click **Generate / rotate companion key**. Copy the **Cloud API URL** and **companion key** somewhere safe. The key is shown only once and revokes any previous one for that workspace.
4. If you have an old companion, stop it before generating a new key. All agents for the same user share this one key.

## 2. WhatsApp companion

1. Install **Node.js 22+** or use a portable Node.js ZIP if permitted by your PC.
2. Download and extract the WhatsApp helper ZIP from the deployed ReplyPilot website (or navigate to `companion/whatsapp/` in the source repository).
3. On Windows, double-click `START-WHATSAPP-WINDOWS.bat`; it now prompts for the URL and key on first launch and creates `.env` automatically. Manual configuration is also possible:

```env
REPLYPILOT_API_URL=https://your-app.netlify.app/api
REPLYPILOT_BRIDGE_KEY=your_generated_64_character_hex_key
POLL_SECONDS=8
```

4. Double-click `START-WHATSAPP-WINDOWS.bat`. It prompts for configuration on first run and installs npm packages as needed. If running Node manually:

```powershell
cd companion\whatsapp
npm install
npm start
```

5. It displays a QR code in the terminal. On your phone, open **WhatsApp → Linked devices → Link a device** and scan it. If a QR code does not render well in your terminal, resize the window or use a different monospace terminal.
6. Keep the console open. Session files are saved inside `companion/whatsapp/auth/` and excluded from Git by `.gitignore`.
7. Send a new message from another number, approve that sender in the inbox if Pilot Mode is on, then send another message. Inspect outgoing status.

**If WhatsApp replies are not sent:** confirm both channel and global AI toggles, Cloudflare live test, allowed sender, the companion displays "connected", and the outgoing message is marked **Sent** rather than **Queued**. If the companion disconnects, the cloud app will retain queued jobs until the connector reconnects or its retry limit is exceeded.

## 3. Instagram companion

1. Install Python **3.11+**, or use an allowed Python environment. This connector uses `instagrapi` (unofficial).
2. Download and extract the Instagram helper ZIP from the website (or use `companion/instagram/`). Double-click `START-INSTAGRAM-WINDOWS.bat`. It prompts for the same `REPLYPILOT_API_URL` and companion key on first run and saves `.env` locally.
3. The launcher installs Python packages and starts the connector. Manual equivalent:

```powershell
cd companion\instagram
py -m pip install -r requirements.txt
py index.py
```

4. Enter your Instagram username and password in the **local terminal** when prompted. They are **not sent to ReplyPilot Cloud or stored in `.env`**. Session cookies/settings are saved locally in `companion/instagram/auth/`.
5. Complete any security challenge through the official Instagram app. Some challenge flows may not be supported by the unofficial client.
6. Keep the terminal running. New incoming text DMs are checked roughly every 90 seconds by default; rate limits/backoff can delay them. This is **not** a push webhook.
7. Test a new DM and verify **Sent** in ReplyPilot. Only one-to-one text DMs are supported.

## Safeguards and limitations

- Use separate test accounts first.
- Keep all companion `.env`, `auth/`, QR and session files private; never upload to Netlify or GitHub.
- Do not post passwords to the ReplyPilot dashboard. Instagram login happens locally on your Windows machine.
- The companion **polls** the cloud outbox to send queued replies. Every outgoing job is acknowledged back to the cloud; dropped connections can delay acknowledgments or lead to retry ambiguity.
- A provider may show that a message arrived even if auto-reply is paused; see the in-app status reason.
- Account bans, CAPTCHA, login challenges and API breakage cannot be prevented by Cloudflare or Netlify.
- This feature cannot provide guaranteed unrestricted 24/7 automation with your PC off. For that requirement, use official Meta APIs and supported accounts.
