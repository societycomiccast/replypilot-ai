# Quick start — ReplyPilot Cloud v1.3

To activate the admin portal, follow [docs/ADMIN-PORTAL.md](docs/ADMIN-PORTAL.md). Deploy to Vercel using your existing Neon `DATABASE_URL` and `ENCRYPTION_KEY`, then create an admin with `npm run admin:create -- owner@example.com` (or verify and promote an existing account via `npm run admin:promote -- owner@example.com`). Open `/admin.html` after signing in. Admin changes are enforced in the backend, not merely hidden in the UI.

---

# ReplyPilot Cloud — Start Here (Vercel + Cloudflare)

## Admin: deploy once

1. **Download** the project ZIP and extract it.
2. Create a **GitHub repository** and upload the **contents** of this folder (not the ZIP itself). Never upload `.env` secrets.
3. Open **Vercel → Add New → Project → Import Git Repository**, choose the repository, keep Root Directory at the folder with `package.json` and `vercel.json`, choose **Other** as the framework if prompted.
4. Add **Neon Postgres** from Vercel Marketplace / Storage. Copy its connection string into `DATABASE_URL` if it isn't populated automatically.
5. Generate and add `ENCRYPTION_KEY` (64-character hex string). Use the PowerShell command in README. Add it under **Vercel → Project → Settings → Environment Variables**, for Production (and Preview if needed).
6. Deploy/redeploy. Visit your Vercel URL. If an environment variable is missing, the landing page tells you exactly which.
7. Create your own account; automatic database migrations run on first registration/DB call.

## Every user: connect AI (no need to edit Vercel)

1. Register at the live ReplyPilot URL with a unique email and 12+ character password.
2. Open Cloudflare → **Workers AI** → **Use REST API** → create a Workers AI API Token. Copy the **Account ID** and token.
3. In ReplyPilot → **Connections & setup** → enter the Account ID/token, choose **Gemma 4 26B** or **GLM-4.7 Flash**, click **Test & save**. It sends a real inference request before saving.
4. In **AI studio**, add your business name, FAQs, tone and instructions. Test in the Playground (does not send a DM).
5. Connect at least one messaging platform below.

## Messaging options — your choice, no Meta API by default

**Default: Personal accounts (no official Meta API).** In ReplyPilot → Connections & setup, leave **Personal WhatsApp (QR)** and/or **Personal Instagram (account login)** selected. Enable and save each channel. Click **Generate / rotate companion key**, then download the appropriate Windows helper ZIP **directly from your deployed ReplyPilot dashboard**. Extract it and double-click its `START-...-WINDOWS.bat`: the first run prompts for your Cloud API URL and companion key. Scan the WhatsApp QR or log in to Instagram in the local terminal. No Meta Developer account or Meta token needed. Node.js is needed for WhatsApp; Python for Instagram. **The PC must stay running.** Unofficial clients can be restricted or disconnected.

**Optional: Official Meta API (only if a user opts in).** Each channel has its own connection-method selector. Selecting Official Meta API reveals Meta credential fields and webhook details. Supported business accounts can use the official mode while the PC is off. You can mix methods across the two channels. Nobody needs official API access to use the default personal-account route.

See `docs/NO-META-API-QUICKSTART.md` and `docs/CONNECT-CHANNELS.md`.

## First live reply (safety-first)

1. Start with a spare account. Leave **Pilot Mode ON**.
2. In **AI studio**, turn global auto-reply ON and Save; enable the platform in Connections.
3. Send an inbound DM from a **different account**.
4. Open Conversations, select the person, click **Allow sender**.
5. Send a **new** inbound DM. Look for an AI reply marked **Sent** (not simply Queued).
6. If it fails, read the orange/red banner and **Activity log**; use **Retry latest AI reply** only when appropriate.

For a complete deployment guide, open `docs/DEPLOY-VERCEL.md`.

## New in v1.3

On **AI & Knowledge → Teach your assistant**, test a question in the Playground, describe the improvement and optionally add a preferred response, **Preview better reply**, then **Save lesson**. This saves prompt guidance for future responses; it does not fine-tune the hosted model. Scroll independently in the Conversation pane and use **Load older messages** to retrieve 60-message pages. See [coaching & history guide](docs/AI-COACHING-AND-HISTORY.md). For upgrades from v1.2 see [upgrade guide](docs/UPGRADE-v1.3.md); no new Vercel secrets required.


## v1.4: Automatic daily briefs + AI remembering contacts

1. In **Vercel → Project → Settings → Environment Variables**, add `CRON_SECRET` to **Production**. Generate a unique 32-byte secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` (do not commit it). Deploy/redeploy after setting it. Keep `DATABASE_URL` and `ENCRYPTION_KEY` unchanged during upgrades.
2. Deploy the included `vercel.json` which schedules a once-daily authorized call to `/api/cron-daily` at **18:30 UTC** (00:00 IST). This is a server-side job; no PC required for daily summarization. The WhatsApp/Instagram Personal companion still needs to stay online to receive/reply to messages.
3. Log in to ReplyPilot → **Daily brief** → set **Business timezone** to the correct IANA timezone (`Asia/Kolkata` for India), turn on **Automatic daily reports**, turn on **Remember each contact** (optional), and click **Save preferences**. Each user opts in separately and needs their own tested Cloudflare credentials.
4. Click **Generate brief** for a previous date to verify end-to-end Cloudflare summarization. Review customer intentions, confirmed actions, suggested next steps, and knowledge-base gaps. **Review facts before adding them to AI Studio**.
5. New replies include the existing recent chat history plus saved daily memory notes from that exact contact. Messages never mix between users/workspaces. Reports are stored in Neon.

**Important:** Summary generation consumes the user's Cloudflare Workers AI allowance. The included daily cron can process a bounded small set of six workspaces per run; do not claim it will reliably generate every report at large SaaS scale without a more frequent cron and a durable queue/worker. Reports include true message counts but analyze up to 180 newest messages (30,000 characters) per day, visibly marked *Partial* when not all were included. See [Daily Insights Guide](docs/DAILY-INSIGHTS.md).
