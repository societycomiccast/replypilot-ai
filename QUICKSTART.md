# ReplyPilot v1.8 — Local Windows Connection Manager (No Docker)

**The v1.7 Windows batch parsing error has been corrected.** The new single Windows helper opens a browser-based LOCAL connection dashboard at `http://127.0.0.1:8799` with real WhatsApp QR and Instagram login controls. Connect WhatsApp, Instagram, or both; status shows live events, and you can stop either service from the page. The main ReplyPilot website, Admin Portal, Cloudflare AI, Neon data, conversations, and Daily Brief are preserved.

Upgrade your **existing Netlify GitHub repository** with this package (do not create a new database or change `ENCRYPTION_KEY`). Download the one helper ZIP in Connections, extract and run `START-REPLYPILOT-WINDOWS.bat`, then paste the Cloud API URL and companion key on the LOCAL dashboard. **Do not upload local `.env` or session files.** See [the v1.8 Windows guide](docs/LOCAL-WINDOWS-CONNECTION-MANAGER.md).

---

# ReplyPilot v1.7 - Quick Start

1. Back up, then upload the full v1.7 package to your existing Netlify GitHub repository.
2. Keep existing `DATABASE_URL` and `ENCRYPTION_KEY` unchanged; verify Netlify deployment and `/api?op=health` version `1.7.0`.
3. Open ReplyPilot > Connections; enable/save Personal WhatsApp and/or Personal Instagram.
4. Download the single updated Windows helper, generate/copy your companion key, configure URL/key in its launcher, start WhatsApp/Instagram/Both.
5. The launcher opens the **main Connections page**. Scan the WhatsApp QR there, or sign in to Instagram there with your browser-encrypted credentials.
6. Verify actual incoming/outgoing messages with secondary accounts. Keep the companion online for personal-account replies.

Detailed steps: [ON-PAGE-WHATSAPP-INSTAGRAM.md](docs/ON-PAGE-WHATSAPP-INSTAGRAM.md). No Meta API is needed by default, but it remains a user-selectable option.

**v1.6.1 Netlify repair:** Read [docs/FIX-NETLIFY-FAILED-DEPLOY.md](docs/FIX-NETLIFY-FAILED-DEPLOY.md) before updating the GitHub repository.

# ReplyPilot AI v1.6 — Netlify Quick Start

This is the **complete Netlify repack** of ReplyPilot Cloud v1.4, **including its Admin Portal**. Docker and Ollama are not required for the web app.

## Required accounts

- GitHub (source repository)
- Netlify (static UI and serverless API)
- Neon (PostgreSQL database)
- Cloudflare Workers AI (each end user supplies their own Account ID and token)

## Publish

1. Extract this ZIP. Upload the **contents** to a private GitHub repository with `package.json` and `netlify.toml` at the repository root.
2. Create a Neon database. In Neon **Connect**, copy the pooled Postgres connection string.
3. Generate a strong encryption key locally using `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
4. Netlify > **Add new project** > **Import an existing project** > GitHub > select repository.
5. Netlify build settings: **Base** blank, **Build** `npm run check && npm test`, **Publish** `public`, **Functions** `netlify/functions` (these are also set in `netlify.toml`). Use Node 22 (`.nvmrc`).
6. In Netlify **Project configuration > Environment variables**, add `DATABASE_URL` and `ENCRYPTION_KEY` (Production, available to Functions). Trigger a new deploy to apply them.
7. Verify `https://YOUR-SITE.netlify.app/api?op=health`; both `database` and `encryption` must be `true`.
8. Register an ordinary account and make sure its data persists, or create an administrator with `node scripts/create-admin.mjs owner@example.com` on your trusted computer (using the same `DATABASE_URL`). To promote an existing user, use `node scripts/promote-admin.mjs your-email@example.com` with that account's password.
9. Sign in, open `https://YOUR-SITE.netlify.app/admin.html`, and configure feature flags.
10. Configure Cloudflare via **Connections & setup > Cloudflare AI**, and test the Playground.

**Optional:** Set `APP_URL=https://YOUR-SITE.netlify.app` in Netlify's Environment variables after your site is named, then redeploy. `CRON_SECRET` is **not required** for Netlify; the platform invokes its own Scheduled Function.

**One Windows download for both channels:** In Connections & setup, download `ReplyPilot-Windows-All-in-One.zip` only once. The Windows launcher lets users choose WhatsApp only, Instagram only, or Both, with **one shared cloud URL/key**. The website stays online, but unofficial personal-account clients still need a permitted always-on PC, with account-restriction risk. Official Meta APIs stay optional.

**Full instructions:** [docs/DEPLOY-NETLIFY.md](docs/DEPLOY-NETLIFY.md) and [docs/ADMIN-NETLIFY.md](docs/ADMIN-NETLIFY.md).
