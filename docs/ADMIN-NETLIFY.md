# ReplyPilot Admin Portal on Netlify

**Live URL:** `https://YOUR-SITE.netlify.app/admin.html`

The Admin Portal is included as `/public/admin.html` plus `/public/admin.css` and `/public/admin.js`. Netlify serves these files as static assets; all admin API operations run through the same **role-checked `/api` Netlify Function**. You do not need a second project or different domain.

## Bootstrap an administrator

Creating a normal user through `https://YOUR-SITE.netlify.app` gives that account the role `member`. **There is no default admin password or publicly exposed promote-admin API.**

- If that user already exists, use the repository script `node scripts/promote-admin.mjs email@example.com` on your trusted machine, with Node.js 22+, the same production `DATABASE_URL` and that user's existing password.
- If you want a separate owner account, use `node scripts/create-admin.mjs owner@example.com`. It asks you to create a new password and refuses to overwrite existing accounts.
- After granting the role, sign out and log in again. Navigate to `/admin.html` or the **Admin portal** navigation item.

**PowerShell (existing member):**

```powershell
cd "C:\Path\To\ReplyPilot-Netlify-v1.5"
npm.cmd install
$env:DATABASE_URL = Read-Host "Paste Neon DATABASE_URL"
node scripts/promote-admin.mjs your-login@example.com
Remove-Item Env:DATABASE_URL
```

This script does not require Docker. Your PC still needs Node.js or the portable Node binary for this one-time action; Netlify hosts the running SaaS afterward.

## What you can manage

| Admin area | What you see/manage |
| --- | --- |
| Overview | User counts, recent active users, sent/queued AI replies, errors and connected channels |
| Users | User identity metadata, last login, user status, connected channel method, activity metrics |
| Feature flags | Platform-wide ON/OFF of registration, WhatsApp, Instagram, personal/official methods, automation, playground, lessons, manual sends, daily insights and contact memory |
| Per-user controls | Allow/restrict individual features while respecting global OFF |
| Account safety | Suspend and restore users; suspension revokes sessions and disables their channels |
| Audit & activity | Review significant server-recorded events and admin actions (not every client click) |
| System health | Check configuration and aggregate operational statistics |

## Suggested initial settings for no-official-Meta users

Keep `whatsapp` and `instagram` ON, `whatsapp_personal` and `instagram_personal` ON, while setting `whatsapp_official` and `instagram_official` OFF. Enable the AI Playground/coaching for your testers. Use Pilot Mode for initial live replies. Turn `registrations` OFF after creating your test users if your site is not yet ready for the public.

**Global OFF overrides user-level ON.** Feature flags control server-side operations (not just UI visibility). They cannot undo a message already transmitted by a companion.

## Security boundaries

Admin APIs require an **authenticated active admin** account, enforced by backend code. The static admin HTML may load for unauthenticated visitors, but it does not grant them database or admin API access. Admin reports do not include raw private customer DM bodies, hashed passwords, login tokens, Cloudflare API tokens, or saved companion keys. Logs contain metadata and may include error messages; avoid pasting sensitive content into admin reason fields.

## Troubleshooting

- **Admin page loads, data says forbidden:** Check that the account role was promoted via script, then sign out/in.
- **User creation disabled:** A global `registrations` OFF blocks signup. Use an existing admin or the secure operator script to create one.
- **Feature seems ON but channel still not sending:** Check global and per-user flags, Pilot Mode/allowed senders, channel enabled state, companion online state and outbox status.
- **Migration from Vercel:** Use the same Neon `DATABASE_URL` and `ENCRYPTION_KEY`; take a backup first.

See [DEPLOY-NETLIFY.md](DEPLOY-NETLIFY.md) for the complete source of every setting and value.
