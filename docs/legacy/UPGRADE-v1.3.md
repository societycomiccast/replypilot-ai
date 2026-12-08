# Upgrade ReplyPilot v1.2 to v1.3 on Vercel

1. Keep your current Neon database and back up it up using Neon's supported backup tools.
2. Download the v1.3 source ZIP, extract its contents, and commit the new files to the **same GitHub repository** already connected to Vercel. Do not commit `.env`, session files or API credentials.
3. In **Vercel → Project → Settings → Environment Variables**, verify the current `DATABASE_URL` and `ENCRYPTION_KEY` remain unchanged; keep `APP_URL` if previously configured. **No new secrets or environment variables are required** for these features.
4. Deploy the new GitHub commit on Vercel and confirm it succeeds in **Deployments**.
5. Sign in, open AI & Knowledge, and hard-refresh the browser (`Ctrl+Shift+R`) if you still see cached UI.
6. Test AI Playground with your Cloudflare account, preview a response correction, save a lesson, repeat your test message, then pause and re-enable the lesson.
7. Open an existing long chat and use **Load older messages**; repeat until all messages are accessible.
8. As admin, confirm the **AI coaching** global feature flag is enabled and that user account policies permit coaching.

The new PostgreSQL `rp_coaching_lessons` table and the `ai_coaching` feature flag are installed automatically by the existing idempotent schema migration. Do not rotate `ENCRYPTION_KEY`: it is used to decrypt existing credentials. Existing chats, users, channel settings, feature overrides and admin roles are preserved.

**Scope:** Vercel hosts the SaaS UI/API, but unofficial personal WhatsApp/Instagram connections still need a running local or hosted companion. This release improves UI and AI prompt instructions, not the reliability of unofficial messaging protocol delivery.
