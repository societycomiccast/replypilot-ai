# ReplyPilot Netlify v1.9 — Quick Start

This version adds **one-step Global Admin login**, retaining the ReplyPilot User Dashboard, AI features, Admin Portal and unified Windows connection manager.

## Upgrade an existing ReplyPilot Netlify site

1. Back up your current GitHub repository and Neon database. Replace project files with the v1.9 update (keep the repository root structure). Netlify deploys when you commit changes to your production branch.
2. Keep your existing `DATABASE_URL`, `ENCRYPTION_KEY`, and `APP_URL` values. Do not generate a replacement encryption key.
3. In **Netlify -> Project configuration -> Environment variables**, create `GLOBAL_ADMIN_PASSWORD` with a **new unique password of 16-200 characters**. Choose the **Production** deploy context and ensure the variable is available to Functions. On some Netlify plans, the scope selection is not shown; the default environment-variable scope applies. Save and redeploy.
4. Open `https://YOUR-SITE.netlify.app/admin.html` and enter the Global Admin password. The email is fixed to **ninadxbuilds@gmail.com**. On first correct login, the owner account is automatically created or promoted: **no scripts or SQL needed**.
5. Verify Admin -> Users, Feature flags, Activity, and System health. Other accounts cannot access protected admin endpoints.
6. To use the rest of the product, open the main ReplyPilot site, configure Cloudflare Workers AI and set up WhatsApp/Instagram connection methods as needed.

**If you already use `ninadxbuilds@gmail.com` as a normal member:** the first verified Global Admin login preserves that user's workspace and history, but updates its regular login password to the new Global Admin password and revokes old login sessions.

## New Netlify installation

1. Import the complete repository into Netlify from a GitHub repository. `package.json` and `netlify.toml` belong at repository root.
2. Create a Neon PostgreSQL database, copy the **pooled** connection string to `DATABASE_URL`.
3. Set a newly generated 64-hex-digit `ENCRYPTION_KEY`, add `GLOBAL_ADMIN_PASSWORD` (16+ characters), and (optionally) `APP_URL=https://YOUR-SITE.netlify.app` under Netlify Production Functions environment variables.
4. Deploy and test `/api?op=health` (both `database` and `encryption` should show `true`).
5. Go directly to `/admin.html` for the owner login, then manage feature flags and registrations.
6. Other users register normally at `/` using their own email and passwords; they receive the standard member role.

## Windows companion for personal WhatsApp / Instagram

One Windows ZIP is included at `/downloads/ReplyPilot-Windows-All-in-One.zip`; after extraction run `START-REPLYPILOT-WINDOWS.bat` and open `http://127.0.0.1:8799`. Configure your Netlify `/api` URL + companion key. Use WhatsApp only, Instagram only, or both. The helper requires Node.js for WhatsApp and Python for Instagram, not Docker. It must remain running for personal-account messages; both integrations are unofficial and may be restricted by the messaging platforms. Official APIs are optional.

## Detailed guides

- [GLOBAL-ADMIN-LOGIN.md](docs/GLOBAL-ADMIN-LOGIN.md): exact Global Admin setup, password reset and troubleshooting.
- [ADMIN-NETLIFY.md](docs/ADMIN-NETLIFY.md): admin security and feature flags.
- [DEPLOY-NETLIFY.md](docs/DEPLOY-NETLIFY.md): full cloud deployment.
- [LOCAL-WINDOWS-CONNECTION-MANAGER.md](docs/LOCAL-WINDOWS-CONNECTION-MANAGER.md): local connections.
- [RELEASE-v1.9.md](docs/RELEASE-v1.9.md): changes and test coverage.

This is a code-tested release. Live Netlify/Neon sign-in and outgoing WhatsApp/Instagram delivery still require verification in your environment.
