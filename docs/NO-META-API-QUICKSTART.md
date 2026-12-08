# Connect personal WhatsApp + Instagram without Meta APIs — default setup

This is the **default** connection method in ReplyPilot Cloud v1.1. No Meta Developer account, WhatsApp Cloud API token, Instagram Business API token or Docker is needed. The user still needs **Cloudflare Workers AI access** to generate responses and a **permitted machine that remains online** to maintain the unofficial messaging sessions.

## 1. On the ReplyPilot Netlify website

1. Create your ReplyPilot account and sign in.
2. In **Connections & setup**, enter your own Cloudflare Account ID and Workers AI token; test and save a supported model.
3. Under WhatsApp, leave **Personal WhatsApp · QR code (default, no Meta API)** selected. Check **Enable this channel** and save.
4. If you also want Instagram, leave **Personal Instagram · account login (default, no Meta API)** selected, enable and save.
5. Click **Generate / rotate companion key** once and copy **Cloud API URL** and **companion key**. Keep the key private; regenerating it disconnects existing helpers until they are reconfigured.

## 2. Download companion(s) from the deployed website

- **WhatsApp:** click **Download WhatsApp helper (.zip)**, extract to a folder on your own computer. Requires Node.js 22+.
- **Instagram:** click **Download Instagram helper (.zip)**, extract it. Requires Python 3.11+ and the `py` launcher.

For each: double-click `START-WHATSAPP-WINDOWS.bat` or `START-INSTAGRAM-WINDOWS.bat`. On the **first launch** the helper prompts for the Cloud API URL and companion key. It stores a `.env` locally, installs its libraries from package registries, then launches. No Docker needed. If your PC blocks Node.js, Python, command scripts or downloads, do not work around your organization's restrictions: use a permitted device or choose a supported official API instead.

WhatsApp shows a QR to scan using WhatsApp → Linked devices. Instagram asks you for your account username/password **in the local terminal**, not in the website. A challenge or 2FA may be required. The Instagram helper checks for incoming text periodically, not in real time.

## 3. Safe first message test

1. Use secondary/test accounts. In AI studio, provide business knowledge and use the **AI playground** to verify live Cloudflare generation.
2. Keep Pilot Mode ON and enable global auto-reply + each channel.
3. From another number/account, send a new DM. Confirm it appears in Conversations.
4. Click **Allow sender** on that conversation (Pilot Mode). Send another new DM.
5. Check the reply's status: **Queued** means waiting for a companion, **Sent** means helper acknowledged a send attempt, **Failed** means check error/Activity log. An app acknowledgment does not guarantee that the recipient read or received the message.
6. The Windows helper must keep running. If the PC sleeps, messages won't sync and replies won't be sent until the connection resumes.

## 4. Official Meta API is optional

Only if a user chooses it, switch WhatsApp or Instagram individually to **Official Meta API (optional)** and supply the relevant approved business/professional account credentials and webhook configuration. This does not affect users who prefer the no-API connection. Mixed setups are allowed.

## Limits and risks

- **Cloudflare access alone is insufficient** for messaging. Netlify hosts the dashboard/API, not persistent WhatsApp Web or Instagram sessions.
- Unofficial login automation is subject to app changes, login challenges, platform terms, rate limits and possible account restrictions/bans.
- WhatsApp QR pairing and Instagram local login are **not features of Netlify**. They're performed by the companion.
- Hosting a helper on an always-on cloud VM instead of Windows is a separate deployment and may have costs; not included as a managed hosted offering.
- To protect your accounts, keep `.env` and `auth/` folders private and use only test accounts until real inbound/outbound delivery is validated.
