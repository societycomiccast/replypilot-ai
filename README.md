# ReplyPilot AI — Netlify v1.9 · Global Admin Login

A multi-user AI-powered inbox SaaS for WhatsApp and Instagram with Cloudflare Workers AI, conversation memory, training/coaching, daily chat summaries, per-user controls and an Admin Portal.

## What's new in v1.9

**Exclusive Global Admin login** at `/admin.html`: the only authorized owner identity is `ninadxbuilds@gmail.com`. Rather than using manual database scripts, the owner configures `GLOBAL_ADMIN_PASSWORD` in the Netlify Production Functions environment, redeploys, and signs in from the dedicated form. The backend validates the password, creates/promotes the owner account if needed and issues an elevated admin session. Ordinary user sessions cannot access Admin APIs, even if the user happens to share the owner email. Password changes invalidate previous elevated sessions. See [Global Admin guide](docs/GLOBAL-ADMIN-LOGIN.md).

The v1.8 Windows Connection Manager remains included and unchanged. It provides the QR pairing and Instagram local login controls at `http://127.0.0.1:8799`. Using unofficial personal messaging integrations requires a running Windows helper, and may lead to account restrictions. Official business messaging integrations remain optional.

## Project architecture

- `public/` — frontend UI (`/` user dashboard; `/admin.html` dedicated admin login & console; unified Windows download).
- `netlify/functions/api.mjs` — Netlify-compatible HTTP API adapter for `api/index.js`.
- `netlify/functions/daily-brief.mjs` — scheduled AI brief worker.
- `lib/` — authentication, single-owner authorization, encrypted credentials, Neon persistence, messaging logic, AI and admin controls.
- `companion/unified-windows/` — one Windows connection helper with local QR / Instagram login controls.
- `tests/` — Node.js backend and security tests.
- `docs/` — setup, deployment and security guidance.

## Required Netlify environment variables

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon PostgreSQL pooled connection URL (keep unchanged when upgrading) |
| `ENCRYPTION_KEY` | 64-hex-character encryption key (keep unchanged when upgrading) |
| **`GLOBAL_ADMIN_PASSWORD`** | New strong unique password, 16-200 characters, stored only as Netlify Function secret |
| `APP_URL` | Optional production URL, e.g. `https://YOUR-SITE.netlify.app` |

Never commit any production secrets, tokens or messaging session files to GitHub. The owner email is fixed in server-side code; it is **not** authenticated merely because someone typed that address.

## Deploy and verify

Deploy the complete package via GitHub -> Netlify, then in the root folder run `npm run prepare:site && npm run check && npm test` to validate your working copy before committing changes. Netlify uses the same build steps. After publishing, open `/admin.html` to sign in as Global Admin and configure feature flags.

[Quick Start](QUICKSTART.md) · [Detailed Netlify Deployment](docs/DEPLOY-NETLIFY.md) · [Admin Setup](docs/GLOBAL-ADMIN-LOGIN.md)

## Test status

89 automated tests passed and desktop/mobile Global Admin sign-in UI was checked with a mocked API; no real production deployment, credentials or messaging accounts were accessed. Test the live instance before allowing public customers. Strong passwords are required; add MFA and operational protections before broad commercial launch.
