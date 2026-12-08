# Upgrade ReplyPilot Cloud v1.3 → v1.4

1. **Back up Neon** using Neon backups/branches before deployment. Do not delete existing user data.
2. Download/extract v1.4 and commit the updated files to the **same GitHub repository** that Vercel deploys.
3. Keep your existing `DATABASE_URL`, `ENCRYPTION_KEY`, and `APP_URL` settings **unchanged**. Add a new unique `CRON_SECRET` for scheduled reports (see [Daily Insights Guide](DAILY-INSIGHTS.md)).
4. Redeploy Vercel. On first backend request, idempotent schema migration v14 adds daily settings, reports and per-contact memory tables. **No existing messages or coaching lessons are deleted.**
5. An administrator may review `daily_insights` and `contact_memory` global/per-user feature flags. By default both capabilities are permitted, but **automatic daily summaries are OFF for every user** until they opt in.
6. A user tests Cloudflare, opens **Daily brief**, selects timezone, enables automatic reports, selects contact memory and saves. Click **Generate brief** for the prior day to verify.
7. Confirm the daily job in Vercel logs and check a real report the next day. Note the default cron handles up to six workspaces per invocation and is a beta capacity limit, not a full-scale SaaS scheduler.
8. Re-test live WhatsApp/Instagram message capture and outgoing delivery separately. A live Vercel deployment does not provide an always-on unofficial personal-account companion.

**Recovery:** Existing v1.3 messages remain in Neon. Keep `ENCRYPTION_KEY` private and stable. If the migration or cron fails, inspect Vercel function logs and rollback the deployment; avoid changing credentials or dropping tables. Reports incur Cloudflare Workers AI Neurons.
