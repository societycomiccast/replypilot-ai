# ReplyPilot Cloud v1.2 — Administration portal

The Admin Console is part of the existing Vercel SaaS. It is available at `https://YOUR-REPLYPILOT-DOMAIN/admin.html`. You do **not** deploy a separate admin server. The page is a frontend only: every admin data API validates the signed-in account's role and active status on the server.

## Included capabilities

| Area | What you can do |
| --- | --- |
| Overview | Total users, 7-day active users, AI sent/queued, errors, channels by method, recent events |
| Users & accounts | Search, page, filter active/suspended, view last seen/login, AI usage and connected channel modes |
| Feature flags | Toggle registrations, AI automation, testing, manual replies, WhatsApp, Instagram, and each Personal/Official method |
| Individual overrides | Disable or permit features for one user (global OFF **always overrides** user-level ON) |
| Access control | Suspend/restore accounts; suspension revokes web sessions and disables their channels |
| Audit activity | Read user events and admin changes separately, with server timestamps, filters and a current-page CSV export |
| System health | Inspect deployed version, configuration presence and messaging operational counters |

The portal **does not expose customer DMs, login passwords, companion keys, Cloudflare tokens or Meta tokens** to administrators. It tracks recorded server-side actions; it is **not** browser click-by-click surveillance. Events already recorded by older versions remain available.

## Upgrade from v1.1 (or an earlier Cloud version)

1. Back up the existing Neon database.
2. Keep the same `DATABASE_URL` and `ENCRYPTION_KEY` values in Vercel. Changing `ENCRYPTION_KEY` makes previously saved credentials unreadable.
3. Deploy the entire v1.2 project via GitHub/Vercel (all files from the ZIP, including `/public/admin.html`, `/public/admin.js`, `/public/admin.css`, `/lib/features.js` and `/lib/admin.js`).
4. Open the ReplyPilot login page once. Schema migration runs automatically on the first API request. Old users remain members; old messaging channel selections remain unchanged.
5. Bootstrap exactly the administrator accounts you intend using the safe operator script below.
6. Sign out and sign in as the administrator. The `Admin portal ↗` navigation appears on the main dashboard; or open `/admin.html` directly.

### First administrator: new account

Run from your OWN trusted computer where Node.js 22+ is available. Docker is not needed. This script needs access to the **same** Neon database as your Vercel project.

**PowerShell example:**

```powershell
cd C:\YourFolder\ReplyPilot-Cloud-SaaS-Vercel-v1.2-Admin-Portal
npm install
$env:DATABASE_URL = "YOUR_NEON_DATABASE_URL"
node scripts/create-admin.mjs owner@example.com
Remove-Item Env:DATABASE_URL
```

The terminal asks for a **new password (at least 12 characters)** without echoing it. The script creates a new admin account only if the email is not already registered. Public registration **never automatically grants admin**. Never commit your production database URL or admin password to GitHub.

### First administrator: existing account

If you already registered with ReplyPilot and want to keep that account, run:

```powershell
$env:DATABASE_URL = "YOUR_NEON_DATABASE_URL"
node scripts/promote-admin.mjs your-existing-login@example.com
Remove-Item Env:DATABASE_URL
```

The script requires the existing account password, verifies it against the stored password hash, and requires database operator access before updating the role. Re-login after promotion to refresh your session. **Do not promote accounts based only on an email address**; the current product has no email verification flow.

## Feature flag behavior

| Flag | When OFF |
| --- | --- |
| `registrations` | New account signup blocked; existing users can still sign in |
| `ai_auto_reply` | New automatic AI replies blocked; queued AI outbox jobs are held for companions |
| `ai_playground` | User cannot run Cloudflare AI Playground tests |
| `manual_replies` | User cannot send manual replies; queued manual companion jobs are held |
| `whatsapp` / `instagram` | That channel cannot receive/process or send new messages through configured connectors |
| `<channel>_personal` | Unofficial local companion for that channel cannot ingest, poll or enqueue new sends |
| `<channel>_official` | Official channel is disabled for incoming processing and new sends |

**Important:** Turning OFF a feature is an emergency stop for NEW server-side work. It cannot retract a reply already sent or stop a job that a companion leased milliseconds before the flag changed. Disabling a channel does not delete the user's saved connection configuration. Also, `official` is always optional; it is never needed just to access the admin portal.

For individual users, use **Users & accounts → Manage → Feature overrides**. Options are `Use global`, `Allow (only while global ON)`, or `Disable`. Registrations are global-only because new visitors have no user account yet. The global flag is the final authority. A change requires a reason and is audit-logged.

## User suspension

Suspending a user revokes their sessions, blocks companion API keys/webhook processing and turns their messaging channels OFF. Restoring them allows sign-in but **does not automatically re-enable channels**. Admin accounts cannot be suspended from the portal, and an admin cannot suspend themselves.

## Privacy and audit records

- User event records live in `rp_events` (account created, login/logout, AI settings, model tests, connection changes, incoming message metadata, AI sends/failures, manual sends, contact controls and retries where recorded).
- Administrator edits live in `rp_admin_audit` (actor, target, change and explanation).
- Logs include **event metadata**, not message bodies, password hashes or AI API secrets.
- The CSV export downloads only the **currently displayed page**, and neutralizes spreadsheet-formula prefixes. For large audits, use the paginated log view or approved database reporting.
- Configure a privacy policy, log retention, incident management, database backups, email verification and production error monitoring before public commercialization.

## Known limitations

- The package does **not** include verified live Instagram or WhatsApp outgoing delivery. Those still depend on separately configured messaging connectors.
- Personal WhatsApp and Instagram use unofficial companion clients. A machine must remain online; integrations may disconnect or trigger provider account restrictions.
- Vercel runs the SaaS web/API layer, not a permanent Baileys or Instagram session. No official API is required unless a user selects that option.
- Automated tests use mock services. Real Vercel/Neon, live Cloudflare inference and live messaging require owner-supplied credentials for verification.
