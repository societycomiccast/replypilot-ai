# ReplyPilot v1.8 — Local Windows Connection Manager (No Docker)

**The v1.7 Windows batch parsing error has been corrected.** The new single Windows helper opens a browser-based LOCAL connection dashboard at `http://127.0.0.1:8799` with real WhatsApp QR and Instagram login controls. Connect WhatsApp, Instagram, or both; status shows live events, and you can stop either service from the page. The main ReplyPilot website, Admin Portal, Cloudflare AI, Neon data, conversations, and Daily Brief are preserved.

Upgrade your **existing Netlify GitHub repository** with this package (do not create a new database or change `ENCRYPTION_KEY`). Download the one helper ZIP in Connections, extract and run `START-REPLYPILOT-WINDOWS.bat`, then paste the Cloud API URL and companion key on the LOCAL dashboard. **Do not upload local `.env` or session files.** See [the v1.8 Windows guide](docs/LOCAL-WINDOWS-CONNECTION-MANAGER.md).

---

# ReplyPilot AI Cloud v1.7 - Browser Pairing

**What's new:** WhatsApp QR pairing and personal Instagram account login are now visible **directly inside Connections**. A running Windows companion remains necessary for unofficial personal accounts, but users no longer scan QR codes from terminals or enter Instagram passwords there. See [step-by-step upgrade guide](docs/ON-PAGE-WHATSAPP-INSTAGRAM.md).

# Deployment fix v1.7

**If Netlify failed because of two old Windows helper ZIPs**, read [docs/FIX-NETLIFY-FAILED-DEPLOY.md](docs/FIX-NETLIFY-FAILED-DEPLOY.md). This package preserves the v1.7 UI, Admin Portal, Cloudflare integration and unified Windows helper.

# ReplyPilot AI Cloud v1.7 — Netlify Edition

**A self-deployable AI inbox SaaS beta**, repackaged for GitHub -> Netlify, with the original ReplyPilot Admin Portal.

## Includes

- Multi-user authentication and separate workspace data in Neon PostgreSQL.
- Admin Portal at `/admin.html` with role checks on every admin API endpoint, global feature flags, per-user overrides, suspension and audit logs.
- User-provided Cloudflare Workers AI inference, AI Playground, Teach Your Assistant lessons and knowledge base.
- WhatsApp and Instagram inbox; each channel can independently use **Personal/Companion** (default) or **Official** (optional). One **all-in-one Windows helper ZIP** supports WhatsApp only, Instagram only or Both via a single launcher and shared connection key.
- Contact conversation memory, scrollable conversation history, human takeover and daily briefs.
- Built-in daily Netlify Scheduled Function (small-workspace pilot only).

## Netlify architecture

```text
Browser -> Netlify CDN (public/index.html, public/admin.html)
        -> /api Netlify Function -> Neon PostgreSQL
                                 -> Cloudflare Workers AI (user-owned credentials)
Personal WhatsApp/Instagram -> unified optional Windows helper (one or both channel processes) -> /api
```

## Deploy instructions

See **[docs/DEPLOY-NETLIFY.md](docs/DEPLOY-NETLIFY.md)** for the complete setup and source of every value. For administrator setup, see **[docs/ADMIN-NETLIFY.md](docs/ADMIN-NETLIFY.md)**.

Netlify stores the service credentials `DATABASE_URL` and `ENCRYPTION_KEY`. Each signed-in customer supplies their **own** Cloudflare Account ID and API token in the dashboard. No `DASHBOARD_PASSWORD`, `BRIDGE_SECRET`, or globally shared Cloudflare token is required for this SaaS edition.

The generated `.env.example` is an example only; **never commit a filled `.env` file or real credentials**. The project `.gitignore` excludes `.env` and session files. `/admin.html` is a static client and **does not bypass** backend admin-role checks.

## Local checks

```bash
npm install
npm run check
npm test
```

To run the UI locally with a temporary test database configuration:

```bash
npm run dev
```

Without a Neon database, `/api?op=health` works but account signup and login will correctly return a configuration error. Netlify Function wrappers are in `netlify/functions/` and the deployment config is `netlify.toml`.

## Not yet production verified

This is a **deployable beta**. The Netlify API adapter and static/admin assets can be tested locally, but real deployment, Neon account configuration, Workers AI inference and actual WhatsApp/Instagram delivery must be validated in your accounts. In particular, personal account automations are unofficial, require a persistent companion machine and may violate platform terms or trigger restrictions.

Netlify's scheduled-function limit is **30 seconds**. The included Daily Brief cron processes **at most two due workspaces** in one run; for a commercial-scale SaaS, implement durable background job processing and recovery. Scheduled reports and AI output are not guaranteed to succeed in every run.

## Existing Vercel deployments

You can migrate the **same Neon database** and `ENCRYPTION_KEY`, preserving accounts and records. Back up the database first. Prevent the old Vercel cron or companion services from continuing to process messages while switching URLs, or you may get duplicated sending. See `docs/MIGRATE-FROM-VERCEL.md`.

## One Windows download (new in v1.7)

Website visitors now download exactly **one** ZIP: `public/downloads/ReplyPilot-Windows-All-in-One.zip`. Extract it and run `START-REPLYPILOT-WINDOWS.bat`. Choose WhatsApp only, Instagram only, or Both. This ZIP contains both connector implementations but **no runtime executables** or account credentials: WhatsApp requires Node.js 22+, Instagram requires Python 3.11+. The launcher prompts for one Cloud API URL and companion key. See [docs/WINDOWS-COMPANION.md](docs/WINDOWS-COMPANION.md).

Maintainers: after editing `companion/unified-windows`, rebuild the static ZIP with `python scripts/build-windows-bundle.py` and commit the updated ZIP. The build command does not synthesize a new bundle automatically.
