# ReplyPilot Netlify v1.9 — Owner-Only Global Admin Access

## Problem addressed

In previous versions, a user had to install Node.js locally, connect to production Neon with `DATABASE_URL`, and run `create-admin.mjs` or `promote-admin.mjs`. When that manual step failed, the Admin Portal displayed Access denied even for the site owner.

## New behavior

- A visible dedicated login form at `/admin.html`, with a fixed, read-only e-mail `ninadxbuilds@gmail.com` and Global Admin password input.
- A single server-side secret, `GLOBAL_ADMIN_PASSWORD`, configured under Netlify Function environment variables. No local scripts or SQL grants are required for the owner.
- The API checks the exact email and compares the submitted password against the Netlify secret **before** granting an admin role or creating an elevated session.
- On first verified login, automatically creates the owner account or upgrades a pre-existing account with that email. Existing workspace ID/data are preserved; its ordinary login password is replaced by the new Global Admin password and existing sessions revoked.
- Separate session elevation: ordinary login, even as the same owner account, cannot access the protected admin APIs without the dedicated Global Admin login.
- Admin access checks pinned email, active status, admin role, and a verified session tied to the current server secret. Rotating the secret invalidates earlier elevated sessions.
- Sign out from the Admin sidebar. Public registration of the reserved Global Admin email is disallowed.
- Wrong password handling and 8-failures/15-minute lockout.

## Not changed

Netlify site, Neon schema records, `ENCRYPTION_KEY`, Cloudflare model, Windows All-in-One Companion, WhatsApp/Instagram messaging methods, User Dashboard, account history, AI Playground, Daily Brief, Global feature flags and user audit views.

## QA results

- `npm run prepare:site` passed (one Windows helper download; no obsolete ZIPs).
- `npm run check` passed (Node static checks).
- `npm test` passed **89 / 89** tests, including 9 dedicated Global Admin tests with a mocked database: owner-only email, missing secret, wrong password, account auto-provision/upgrade, rate limiting, ordinary-session denial, elevated-session rotation and registration guard.
- Headless browser UI checks passed on desktop (1440x900) and mobile (390x844): dedicated login displayed, fixed email, password input, error feedback.
- Simulated successful sign-in -> dashboard render -> sign-out passed using browser API mocks.

## Limitations

No real Netlify deployment, Neon production session or real owner-password login was performed. These require your Netlify credentials and password, which you should not share in chat. For a public commercial platform, add MFA, more robust IP-aware rate limiting, recovery policies and monitoring.
