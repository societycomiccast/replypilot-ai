# ReplyPilot Cloud v1.4 — Daily Brief + Private Contact Memory

**New:** Contact-specific conversation memory across days, AI-generated daily operations reports, actionable follow-ups, and reviewable knowledge-base gaps. Reports are isolated by user/workspace. Automatic daily generation is **opt-in** and requires Vercel Cron with `CRON_SECRET`. Read [Daily Brief Guide](docs/DAILY-INSIGHTS.md) and [Upgrade to v1.4](docs/UPGRADE-v1.4.md).

**Limits:** Reports analyze up to 180 newest messages / 30,000 characters per workspace per date, with explicit completeness indicators and exact daily counts. The included daily cron processes up to six workspaces per invocation; larger rollouts need a durable queued worker or more frequent scheduled runs. Saved conversation notes are AI-generated context, not guaranteed facts. Live Meta delivery and Vercel deployment require verification with your own accounts.

---

# Previous releases — Admin Portal + Feature Flags

**New:** Role-protected administration console at `/admin.html`. Track users, meaningful actions and channel status; manage WhatsApp and Instagram global/per-user flags, each with Personal/Official modes. [Read the Admin Setup Guide](docs/ADMIN-PORTAL.md).

**Security:** New accounts are normal members. The owner creates or promotes an administrator through a trusted local CLI connected to Neon; public signup never grants elevated access. Administrators see account/activity metadata, not message bodies or connection secrets.

**Deploy:** Import this project to Vercel and keep your existing `DATABASE_URL` and `ENCRYPTION_KEY`. Schema is upgraded automatically. See [v1.2 Release Notes](docs/RELEASE-v1.2.md) and [QA verification](docs/QA-VERIFICATION.md).

**Messaging limitation:** Vercel alone cannot keep unofficial personal WhatsApp/Instagram sessions running continuously. Personal mode still requires the original companion online and may risk account restrictions. Official mode stays optional by user choice. Real outgoing delivery must be verified on test accounts before commercial use.

---

# ReplyPilot Cloud — Self-service AI Inbox for Vercel

**Version 1.4 · Cloudflare BYOK · WhatsApp + Instagram · Multi-user**

ReplyPilot is a browser-based AI inbox intended for individuals, creators, communities and small businesses. It lets **each registered user connect their own Cloudflare Workers AI account**, configure business knowledge, and manage incoming WhatsApp/Instagram messages in a single dashboard.

The web app runs on **Vercel**. Persistent user data lives in **Neon Postgres**. Cloudflare hosts the AI model. There is no Ollama, GPU, Linux instance or Docker requirement for the Vercel app.

**Important distinction:** The hosted app alone cannot link personal WhatsApp or Instagram accounts via QR/password and stay online independently. It supports two messaging delivery modes:

| Messaging mode | Default? | Meta Developer app? | PC may be off? | For whom? |
| --- | --- | --- | --- | --- |
| **Personal account — Windows companion (unofficial)** | **YES** | **No** | **No**, a companion must stay running | Existing personal WhatsApp/Instagram accounts (QR/local login) |
| **Official Meta API** | **No, opt-in for each channel** | **Yes** | **Yes** | Business/Professional accounts with approved API access |

**Your users decide separately for WhatsApp and Instagram.** Personal-account mode is preselected. Official Meta API setup is **never mandatory** for registration, Cloudflare AI configuration, or personal-account connections. A user can also mix modes across channels.

Cloudflare AI **is not** a WhatsApp/Instagram connection. It only generates reply text. This is a real technical distinction, not a setup option that can be skipped.

## Download / Deploy

You can upload this project folder to a **GitHub repository** and select **Import Project** in Vercel. Select the **Other** framework preset if asked. Root directory should be this folder, and deployment output is handled by `public/` and `api/index.js`.

Read **[QUICKSTART.md](QUICKSTART.md)** for a short walkthrough or **[docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md)** for full steps.

### Environment variables (set in Vercel, not in the browser)

| Variable | Required | Where it comes from |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon Postgres connection string from Vercel Marketplace / Neon |
| `ENCRYPTION_KEY` | Yes | **You generate** a random 32-byte key, encoded as 64 hex characters |
| `APP_URL` | No | Canonical production `https://your-project.vercel.app` URL; helps generate stable webhook URLs |
| `CRON_SECRET` | **For automatic daily briefs** | Generate a unique random secret and set it in Vercel Production environment variables |

To generate `ENCRYPTION_KEY` on any Windows PC with PowerShell:

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
```

Or in a Node terminal:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

**No global `DASHBOARD_PASSWORD`, `BRIDGE_SECRET`, or Cloudflare token needs to be put into Vercel env variables.** People register accounts and enter their *own* Cloudflare API tokens via the dashboard. Personal-account companions use an individual, generated key.

## What works in this release

- Registration and login with 12+ character passwords and server-side sessions.
- Isolated workspaces per user.
- Encrypted-at-rest Cloudflare and Meta credentials (AES-256-GCM, master key from Vercel env).
- Model selection for Cloudflare-hosted Gemma 4 26B or GLM-4.7 Flash.
- Live Cloudflare test request and response; errors are surfaced, **not** marked green automatically.
- Assistant instructions, tone, business FAQ/knowledge, reply-length control.
- Real inbox with messages stored in Postgres.
- Global AI pause, individual channel pause, contact allowlist pilot mode, human takeover.
- Auto-reply generation and send/queue status tracking; manual replies; retry on explicit demand.
- Optional, opt-in official WhatsApp Business and Instagram Professional webhook adapters with HMAC-SHA256 verification.
- **Default no-Meta-API experience** with downloadable WhatsApp (QR) and Instagram (local login) Windows helpers and guided first-run setup.
- Conversation idempotency and duplicate AI response prevention using unique indexes.
- Event log with error messages and status explanations.
- Responsive desktop/mobile dashboard. No external frontend CDNs required.

## File layout

```text
api/index.js                  Vercel Web Handler (REST, webhooks, companion)
lib/                          Auth, database, crypto, AI, messaging pipeline
public/                       Dashboard HTML/CSS/JavaScript
companion/whatsapp/            Optional Windows QR-pairing client (Node.js)
companion/instagram/           Optional Windows IG client (Python)
docs/                          Deployment, companion, security, testing guides
scripts/dev.mjs                Local development adapter (Node.js)
vercel.json                    Functions and security headers
.env.example                   Vercel environment variable examples
```

## AI pipeline

Incoming webhook / companion message → verify sender/source → store & deduplicate → check global AI, channel toggle, Pilot Mode and human takeover → Cloudflare Workers AI → create outgoing message → official Meta API immediately sends **or** a Windows companion picks it up → confirm delivery status.

**Queue status is not delivery success.** An outgoing message is counted as sent only after the official provider accepts it or the companion acknowledges it.

## Important safety and operational limits

1. **Official Meta API requires real credentials and approval.** This source code does not create your Meta app or bypass Meta's messaging policy. WhatsApp service windows/template requirements and Instagram user-initiated conversation restrictions apply.
2. **Personal account automation is unofficial.** QR/password accounts may be blocked, logged out, challenged or suspended. Do not use a valuable account as your first test. QR login and Instagram login happen **only on your Windows companion**, never inside Vercel.
3. **Windows companion is not 24/7 cloud hosting.** It must stay open on a permitted computer. Vercel Functions aren't a durable host for permanent WhatsApp Web/Instagram personal sessions.
4. **No durable cloud queue/worker yet.** When enabled by the user, official webhooks are verified and processed in the invocation. At significant scale or under outages, you should add a durable queue and job worker before production use. Companion outbox jobs are persisted in Neon with leases and retry limits.
5. **No email verification, password reset, comprehensive abuse quotas, or billing yet.** An admin console IS included. This is a deployable multi-tenant foundation, **not a fully hardened public SaaS ready to sell without further engineering**. Add these safeguards before opening registration widely.
6. **Cost/plan terms.** Cloudflare Workers AI free allowance applies per user's Cloudflare account and may run out. Neon has its own limits. **Vercel Hobby permits non-commercial personal use only; commercial SaaS requires eligible paid Vercel service.**
7. **Live account tests not run here.** Automated unit and browser-layout tests are included; no user credentials or accounts were available for real WhatsApp/Instagram or Cloudflare delivery. Run the release checklist in `docs/TEST-PLAN.md` before using customer accounts.

## Testing

```sh
npm install
npm test
npm run check
```

For local development, copy `.env.example` to `.env` and fill it, then `npm run dev`. App URL is `http://127.0.0.1:8787`. Tables are created automatically on first request once Neon is reachable.

> Security reminder: Never commit real `.env` files, WhatsApp/Instagram session backups, API tokens, companion keys or screenshots exposing credentials.

### User onboarding (no Meta API by default)

Register → connect your own Cloudflare ID/token → choose the **Personal account** connection (already selected) → enable channel → generate a companion key → download the corresponding Windows ZIP from Connections → run the helper, enter the key and link the account locally → test a new message in Pilot Mode. See **[docs/NO-META-API-QUICKSTART.md](docs/NO-META-API-QUICKSTART.md)**.

**No Docker required.** You still need Node.js for WhatsApp or Python for Instagram. Unofficial session hosting does **not** happen on Vercel; a permitted, always-on machine is needed. No fully cloud-hosted personal account connection is implemented in this package.

### Credit

ReplyPilot Cloud was prepared with the help of AI and **NinadXBuilds**. Included code is intended as a customizable product foundation.


## New in v1.3 — AI coaching and unlimited chat history

**AI & Knowledge → Teach your assistant** now supports testing a customer message, previewing a corrective instruction, saving/pausing/deleting lessons (prompt guidance, not model fine-tuning). The inbox uses an independently scrolling message pane with 60-message pagination. See [AI coaching and history](docs/AI-COACHING-AND-HISTORY.md) and [upgrade from v1.2](docs/UPGRADE-v1.3.md).

### New in v1.4: daily briefing and private contact memory

Once per workspace, enable automatic daily briefs under **Daily brief**, set your timezone (for example `Asia/Kolkata`), then save. The protected Vercel Cron endpoint generates yesterday's report with **What happened**, **Actions taken**, **Next steps**, **What customers wanted** and **Knowledge gaps**. Contact notes are saved privately and added to new AI replies for that same contact only. Manual generation and regeneration are available. AI coaching lessons remain separate and user-approved. **Contact memory draws from daily notes**; generate at least one report to start accumulating that longer-term context. See [docs/DAILY-INSIGHTS.md](docs/DAILY-INSIGHTS.md).
