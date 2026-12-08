# ReplyPilot AI v1.6 - Complete Netlify deployment guide

**Goal:** Deploy the full ReplyPilot multi-user website, backend API, AI Playground, Daily Brief and **Admin Portal** to Netlify using GitHub and Neon. This guide is for someone using a Windows PC with no Docker installed.

## 0. What is deployed and what is not

| Component | Hosting service | Runs when your PC is off? |
| --- | --- | --- |
| User dashboard, `public/index.html` | Netlify CDN | Yes |
| Admin Portal, `public/admin.html` | Netlify CDN + role-restricted API | Yes |
| `/api?op=...` | Netlify Functions (`netlify/functions/api.mjs`) | Yes, on incoming requests |
| User accounts, sessions, settings, conversations | Neon PostgreSQL | Yes |
| AI replies and daily summaries | Customer's Cloudflare Workers AI account | Yes, when called by the backend |
| Scheduled Daily Brief pilot | Netlify Scheduled Function | Yes, limited capacity/timeouts |
| Personal WhatsApp and Instagram QR/login sessions | Separate companion on a PC/VM | **No**: the companion must stay online |

Official Meta APIs remain **optional and off by user choice**. Unofficial personal-account connectors can be restricted or disconnected by Meta and must only be used after risk review. There is no Docker requirement for Netlify.

## 1. Accounts required

| Service | Create here | What you get |
| --- | --- | --- |
| GitHub | https://github.com | A private source-code repository |
| Netlify | https://app.netlify.com | A `*.netlify.app` production website |
| Neon PostgreSQL | https://console.neon.tech | `DATABASE_URL` connection string |
| Cloudflare Workers AI | https://dash.cloudflare.com | Each user's **own** Workers AI Account ID + API token |

### Required deployment secrets

| Name | Provided by | Where entered | Example shape |
| --- | --- | --- | --- |
| `DATABASE_URL` | Neon Console -> project -> **Connect** -> select branch/database/role -> copy pooled connection string | Netlify Project configuration -> Environment variables | `postgresql://user:pass@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require` |
| `ENCRYPTION_KEY` | **Generate locally**, no provider supplies it | Netlify Environment variables | 64 random hexadecimal characters |
| `APP_URL` (recommended) | Netlify -> project -> domain/overview | Netlify Environment variables | `https://replypilot-example.netlify.app` |
| Cloudflare Account ID | Cloudflare -> Workers AI -> **Use REST API** -> Get Account ID | **Inside each user's ReplyPilot account**, not Netlify | 32 hexadecimal characters |
| Cloudflare API token | Cloudflare -> Workers AI -> Use REST API -> **Create a Workers AI API Token** | **Inside each user's ReplyPilot account**, not Netlify | Long private token string |
| Companion key | ReplyPilot -> Connections & setup -> **Generate / rotate companion key** | User's local WhatsApp/Instagram helper | 64-character private key |
| Companion API URL | ReplyPilot -> Connections & setup, or Netlify's production site URL plus `/api` | User's local messaging helper | `https://replypilot-example.netlify.app/api` |

**You do NOT need** `DASHBOARD_PASSWORD`, `BRIDGE_SECRET`, or `CRON_SECRET` in Netlify's multi-user SaaS edition. The old Windows-only versions used the first two. The old Vercel cron used `CRON_SECRET`; Netlify runs the scheduled function internally.

## 2. Download and extract the project

1. Download `ReplyPilot-AI-Netlify-v1.6-Admin.zip` from your ChatGPT response.
2. In Windows, right-click -> **Extract All**.
3. Open the new `ReplyPilot-Netlify-v1.6` folder. At the top level you must see:

```text
ReplyPilot-Netlify-v1.6/
  netlify.toml              <-- Netlify deployment setup
  .nvmrc                    <-- Node 22
  package.json
  api/                      <-- Existing ReplyPilot request handlers
  lib/                      <-- Backend, AI, auth, admin, data layer
  netlify/functions/
     api.mjs                <-- /api endpoint
     daily-brief.mjs        <-- Daily Report scheduler
  public/
     index.html             <-- User dashboard
     admin.html             <-- ADMIN PORTAL
     app.js / admin.js
     styles.css / admin.css
     downloads/             <-- Optional Windows companions
  scripts/
     create-admin.mjs
     promote-admin.mjs
  companion/
  docs/
```

**Do not upload only the `public/` folder**. Your backend and Admin Portal require the full project. Never commit `.env` with real values; `.env.example` is only a sample.

## 3. Create a GitHub repository

1. Go to https://github.com, sign in, press the **+** menu -> **New repository**.
2. Repository name: `replypilot-netlify` (any unique name is fine).
3. Visibility: **Private**. Leave automatic README, .gitignore and license generation unchecked, because the project includes those.
4. Click **Create repository**.
5. Add the **contents** of your extracted `ReplyPilot-Netlify-v1.6` directory to this repository. If using Git, the commands from inside the extracted directory are:

```powershell
git init
git add .
git commit -m "Add ReplyPilot Netlify v1.6"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-USERNAME/replypilot-netlify.git
git push -u origin main
```

Replace the GitHub user and repository URL with your actual values. If using the GitHub website, choose **Add file -> Upload files** and upload the source folder contents (use your browser's supported folder upload or upload multiple folders), then check that `netlify.toml` is at the repository root. Make sure no secrets or personal account sessions appear in the commit.

### Correct GitHub layout

```text
repo root/
  netlify.toml
  package.json
  api/
  lib/
  netlify/
  public/
  scripts/
  companion/
```

Incorrect: placing these files inside an extra nested ZIP directory and leaving `netlify.toml` one level below the repository root without adjusting Netlify's Base Directory.

## 4. Create the Neon PostgreSQL database

1. Open https://console.neon.tech and sign up or sign in.
2. Click **New Project**, name it `replypilot-db`, select a suitable nearby region and keep the default `neondb` database if offered.
3. Create the project. Open its **Connect** dialog.
4. Select the main/production branch, desired database (`neondb`) and role.
5. Turn on **Connection pooling** (recommended for serverless services), then copy the full PostgreSQL URL. It normally contains `-pooler` in the host name.
6. This value is your **`DATABASE_URL`**. Store it securely. Do not paste it into GitHub or a public screenshot.

Example **format only**, not a real connection:

```env
DATABASE_URL=postgresql://neondb_owner:EXAMPLE_PASSWORD@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require
```

If migrating existing ReplyPilot v1.4, use the **existing Neon database**, not a new empty one, and make a backup first. Keep the exact existing encryption key, described below.

## 5. Generate the ENCRYPTION_KEY on Windows

This 32-byte secret encrypts user Cloudflare/Meta credentials in Neon. **It is not a Cloudflare token.**

### Method A: Node.js 22+ (including portable Node)

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the 64-character hex result without any spaces.

### Method B: Windows PowerShell (no Node installation required)

```powershell
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
$rng.Dispose()
```

Copy the single 64-character output. If migrating an existing database, **DO NOT generate a new key**; use the same `ENCRYPTION_KEY` from Vercel. Changing it breaks decryption of existing stored tokens.

## 6. Import GitHub into Netlify

1. Open https://app.netlify.com and sign in, ideally with GitHub.
2. Choose **Add new project** -> **Import an existing project** (also shown as **Import a Git repository**).
3. Choose **GitHub**, grant Netlify access to your repository (select only this repo if available), then choose `replypilot-netlify`.
4. Confirm these settings (the included `netlify.toml` already sets them):

| Setting | Value |
| --- | --- |
| Project/site name | `replypilot-yourbrand` (must be available) |
| Production branch | `main` |
| Base directory | repository root (blank) |
| Framework | Other / no framework |
| Build command | `npm run check && npm test` |
| Publish directory | `public` |
| Functions directory | `netlify/functions` |
| Node version | 22 (the repository includes `.nvmrc`) |

5. Click **Deploy** or **Publish**. Netlify installs dependencies, checks the source and deploys static pages + two Functions.
6. Your site will have an address such as `https://replypilot-yourbrand.netlify.app` (choose an available site name). You can change it under the site/project's domain settings.

If the first deployment runs before you have entered the environment variables, static pages may load with a setup-warning screen. This is expected; finish Step 7 and redeploy.

**Do not upload the ZIP as an isolated HTML/static site**: a static-only upload cannot provision the `/api` Functions needed for accounts, admin, AI or database access. Git-connected deployment is the supported workflow for this package.

## 7. Add environment variables to Netlify

Open **Netlify -> your project -> Project configuration -> Environment variables -> Add a variable**.

Create these values:

| Key | Value you paste | Scope | Context |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Full pooled Neon PostgreSQL URL** from Step 4 | Functions (or All) | Production |
| `ENCRYPTION_KEY` | Exact 64-character hex key from Step 5 | Functions (or All) | Production |
| `APP_URL` | `https://YOUR-SITE.netlify.app` (no trailing slash) | Functions (or All) | Production |

If you use Netlify's free plan and the UI doesn't offer per-scope controls, leave the default scopes; **make sure Functions can access these values**. Avoid setting sensitive values in `netlify.toml`, since it is committed to GitHub. Select the **Production** deploy context. If you want Deploy Previews to run a functioning app, configure **separate staging database credentials**, not the production credentials.

**No Cloudflare token in Netlify here.** Each ReplyPilot user enters their own token inside their account later.

## 8. Redeploy with the environment variables

Netlify must build and deploy after you change environment values.

1. Open **Deploys** (sometimes **Deployments**) for your project.
2. Click **Trigger deploy** -> **Deploy site** (or use the latest deploy's **Retry deploy** option).
3. Open the production URL once deployment is complete.
4. Test the backend URL:

```text
https://YOUR-SITE.netlify.app/api?op=health
```

Expected shape:

```json
{
  "ok": true,
  "name": "ReplyPilot Cloud",
  "version": "1.5.0",
  "configured": {"database": true, "encryption": true}
}
```

**Warning:** This checks that values are set and encryption-key format is valid. It does **not** execute a database query. Successfully registering and logging in a user is the next real Neon test.

## 9. Register and log in

1. Open `https://YOUR-SITE.netlify.app/`.
2. Choose **Create account** (unless registrations were disabled on an existing database).
3. Enter a name, valid email and password of at least 12 characters. This creates a **member** account, not an admin.
4. Log in and confirm the user dashboard opens and persists settings after refresh. The database schema is initialized when an authenticated operation is attempted.

If registering fails, check **Netlify -> Logs/Functions -> api** and the Neon connection string, role and allowed database. Never log real passwords or paste keys in support screenshots.

## 10. Create your Admin Portal account

The Admin Portal is **already included**. Its URL is:

```text
https://YOUR-SITE.netlify.app/admin.html
```

Browsing to that page does not give admin rights. **Admin API endpoints verify the signed-in user's active administrator role.** The site has no default admin password.

### Option A: Promote your existing logged-in account (recommended)

Use a trusted computer with Node.js 22+; **Docker is not required**. Extract this source project and open PowerShell in the root containing `package.json`:

```powershell
npm.cmd install
$env:DATABASE_URL = Read-Host "Paste your Neon pooled DATABASE_URL"
node scripts/promote-admin.mjs YOUR_REGISTERED_EMAIL@example.com
Remove-Item Env:DATABASE_URL
```

Replace the example email with your real existing login email. The script asks for that account's **current password** (not echoed), verifies it and upgrades only that user. You must have trusted operator access to the database URL. If you're using portable Node, use its `node.exe` path. Do not put the DB URL in a committed file.

Sign out of ReplyPilot and sign in again. Open `/admin.html`.

### Option B: Create a separate, new admin

If you prefer a dedicated owner identity not yet registered:

```powershell
npm.cmd install
$env:DATABASE_URL = Read-Host "Paste your Neon pooled DATABASE_URL"
node scripts/create-admin.mjs owner@example.com
Remove-Item Env:DATABASE_URL
```

The script requests a new password (12+ characters). It refuses to upgrade an email that is already registered; choose Option A to promote an existing account.

**Never expose these admin scripts through the public `/api`**. They are local operator utilities, not user-facing endpoints.

## 11. Configure the Admin Portal

Sign in as admin and open **Admin Portal** in the sidebar or `/admin.html`.

Suggested settings for a small **no-official-Meta-API pilot**:

| Feature key | Initial setting | Purpose |
| --- | --- | --- |
| `registrations` | ON while onboarding testers; then OFF | Prevent strangers creating accounts |
| `ai_playground` | ON | Users can test Cloudflare models |
| `ai_coaching` | ON | Teach Assistant from the Playground |
| `ai_auto_reply` | ON for approved testers | Enables new automated replies |
| `manual_replies` | ON | Human replies are possible |
| `contact_memory` | ON | AI can reuse contact context |
| `daily_insights` | ON | Daily reports for opted-in users |
| `whatsapp` and `instagram` | ON only for platforms being tested | Channel master switches |
| `whatsapp_personal`, `instagram_personal` | ON | Personal/companion mode |
| `whatsapp_official`, `instagram_official` | OFF | Official Meta APIs remain optional |

Admin sections: **Overview, Users, Feature Flags, Activity/Audit, System Health**. Account suspension revokes sessions and disables channels. Individual overrides can restrict a user even when the global feature is ON; **global OFF always wins**.

The admin console does **not** give admins unrestricted access to raw private DMs, Cloudflare tokens, passwords or session keys. Server-side role checks control admin operations. Read `docs/ADMIN-NETLIFY.md` for details.

## 12. Connect each user's Cloudflare AI

This is **not** configured as a global Netlify environment variable. Each business or user connects their own AI account.

1. User opens https://dash.cloudflare.com and signs in.
2. Cloudflare -> **Workers AI** -> **Use REST API**.
3. Click **Create a Workers AI API Token**, review the requested permissions, create and copy the token.
4. Copy **Account ID** from the same REST API panel.
5. Open ReplyPilot -> **Connections & setup** -> **Cloudflare AI**.
6. Paste **Account ID** + **API token**, choose a supported model (e.g. Gemma 4 26B) and click **Test & Save**.
7. Open **AI & Knowledge** -> **AI Playground**, enter a fictional customer question and verify the reply.
8. Add verified business facts and use **Teach Your Assistant** to preview corrections and save lessons.

Cloudflare has free inference allowances, but requests can fail or incur charges on a paid account when limits are exceeded. Verify the latest model availability and the account's usage before automating real replies.

## 13. Connect personal WhatsApp and Instagram (NO official Meta API)

**These are user-selected, unofficial integrations, not services hosted persistently by Netlify.**

1. In ReplyPilot -> **Connections & setup**, choose **Personal account / Companion** for each channel, toggle that channel on and save.
2. In the same page, click **Generate / rotate companion key**. Copy the key **now** (it is only shown once).
3. Copy the **Cloud API URL** from the page, e.g. `https://YOUR-SITE.netlify.app/api`.
4. Download **one all-in-one Windows ZIP** from the page: `ReplyPilot-Windows-All-in-One.zip` (also in `public/downloads/`).
5. Extract the ZIP and double-click **START-REPLYPILOT-WINDOWS.bat**. Select **1 WhatsApp only**, **2 Instagram only**, or **3 Both**. The first run prompts for the Cloud API URL and key once; subsequent runs reuse a shared `.env`.
6. WhatsApp requires **Node.js 22+** to display a pairing QR through Linked Devices. Instagram requires **Python 3.11+** for a local account login. Both mode requires both runtimes and opens two terminal windows. No Docker is required.
7. Leave each selected connector window running with network access. **When that computer or process stops, personal-account messages and automatic replies stop**, even though the Netlify website remains available.
8. Keep **Pilot Mode ON** and use a secondary/test account; allow that one sender in Conversations and send a new test message. Do not launch the same connector twice. Verify receiving, AI generation, outbox status and actual delivery in the destination app.

**Risk:** Unofficial WhatsApp/Instagram client automation may break, be challenged or violate platform terms. Account restrictions are possible. Cloudflare access alone does not make personal messaging connections work.

## 14. Daily Brief schedule and contact memory

This Netlify edition deploys an internal scheduled function called `daily-brief` set to `30 18 * * *`, which is **18:30 UTC** / **00:00 IST**. This runs for the previous date relative to the user's timezone.

1. In ReplyPilot -> **Daily Brief**, enable **Automatic daily reports** and select the business timezone (such as `Asia/Kolkata`).
2. Enable contact memory if desired.
3. Save the settings and ensure Cloudflare AI works in the Playground.
4. Generate a single date's report manually once to verify it can read chats and call the model.
5. To test the scheduler, open Netlify -> **Functions** -> **daily-brief** -> **Run now** and check its logs.

**Important limitation:** Netlify Scheduled Functions have a **30-second execution limit**. This package limits automatic processing to **two due workspaces per run**. It is not a complete scalable queue, and large/multiple accounts may need a paid worker service/queue. A user can manually generate a missing report from the dashboard; do not promise every registered user guaranteed daily delivery in beta.

## 15. End-to-end QA before public launch

- `https://YOUR-SITE.netlify.app/` loads the member dashboard.
- `https://YOUR-SITE.netlify.app/admin.html` loads the Admin Portal; non-admin admin API requests are denied.
- `https://YOUR-SITE.netlify.app/api?op=health` returns healthy configuration flags.
- Signup/signin works and persists in Neon.
- New admin promoted using the operator script can open admin data; member cannot.
- Global and per-user flag changes are enforced by the API, not just hidden in the UI.
- Cloudflare **Test & Save** generates a real model answer using the user's account.
- AI Playground and Teach Your Assistant save/reuse lessons.
- Inbound test messages are recorded, AI responds, replies go through the outbox, and actual delivery is verified on a secondary messaging account.
- Scrollable history, human takeover, inbox filter and contact memory work.
- Daily Brief generates from stored data and logs the requested completed day, with accurate sent/queued distinctions.

## 16. Common Netlify errors

| Symptom | Explanation/check |
| --- | --- |
| Homepage works but login returns 404 | `netlify/functions/api.mjs` missing, wrong functions path, or missing `netlify.toml` |
| `/api?op=health` shows database=false | `DATABASE_URL` not added to Netlify Functions environment or not redeployed |
| Encryption=false | `ENCRYPTION_KEY` is not 64 hex characters |
| Registration returns 503 | Check Neon URL, database role/access, Netlify API logs |
| `admin.html` opens but access is denied | The account must be operator-promoted to role `admin`; then sign out/in |
| Scheduled brief not running | Check Functions -> daily-brief, Production deployment and opt-in state; see 30-second limit |
| Cloudflare AI test fails | Re-check Cloudflare token/account/model and daily usage, no need to set token in Netlify |
| WhatsApp/Instagram inbox not updating | Personal connector machine must stay online, update its cloud URL to Netlify and check credentials |
| AI reply is queued but not delivered | Restart companion, review feature flags, Pilot Mode and client send errors |
| Git push didn't update Netlify | Check connected GitHub repo, branch and Deploys logs |

## 17. Pricing and production precautions

Netlify and Neon offer free tiers with usage limits. Netlify's credit-based Free plan has hard monthly limits; public use may require a paid tier. Cloudflare Workers AI likewise has free allowance limits, not unlimited free usage. For a public SaaS, add email verification, password reset, formal privacy policies, data retention/deletion, consent handling, rate limiting, monitoring, backups, abuse mitigation and durable message-processing/cron queues.

**Status:** This Netlify package's adapters and source are locally testable and its source-level automated tests are included. It has not been deployed to your real Netlify, Neon or Cloudflare accounts, and outgoing real WhatsApp/Instagram messages are not live-verified here. Treat deployment as a controlled beta test until the above checks pass.
