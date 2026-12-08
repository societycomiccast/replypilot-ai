# Existing Vercel -> Netlify migration without data loss

1. **Back up your Neon PostgreSQL database** before changing production infrastructure.
2. Download this Netlify v1.5 ZIP and upload source files to a new GitHub repository or branch. Do not replace the old production deployment until Netlify has passed its smoke tests.
3. Create the Netlify project from GitHub and set **the exact same** `DATABASE_URL` and `ENCRYPTION_KEY` from the existing Vercel deployment. Changing encryption keys makes existing stored Cloudflare/Meta credentials unreadable. The application migrations are additive.
4. For a parallel staging test, use a **separate Neon staging branch/database and a test encryption key** so two live app installations cannot process the same real customer messages.
5. Deploy Netlify and verify `/api?op=health`, register/login, AI playground, admin role and flags.
6. Before switching live messaging, **disable the previous Vercel cron** and stop/repoint all existing companion services. Do not let two deployments share the same live companions/outbox simultaneously.
7. In Netlify, set `APP_URL=https://YOUR-SITE.netlify.app`, then redeploy.
8. Generate/rotate companion keys from the new Netlify dashboard if needed; update Windows helper `REPLYPILOT_API_URL` to `https://YOUR-SITE.netlify.app/api` and pair/test with a secondary account.
9. Update any **optional** official webhook callback URLs; official Meta APIs are not required for personal accounts.
10. After successful end-to-end verification, stop your old Vercel deployment. Keep the database backups, review logs, and check duplicate prevention/queued replies.

## Common pitfalls

- The Netlify publish directory must be `public`, not the repository root.
- `ENCRYPTION_KEY` must be the **same 64 hex characters**, not regenerated for an existing database.
- `APP_URL` is your public **Netlify** domain, not your old Vercel domain.
- `CRON_SECRET` belongs to the old Vercel scheduled-job design; this Netlify edition does not need it.
- If registration is disabled via admin feature flags, the first admin must be created from a trusted terminal with database access.
