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
