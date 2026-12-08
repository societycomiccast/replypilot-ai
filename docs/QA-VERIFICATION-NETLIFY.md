# Netlify v1.5 - Test report and production verification

## Automated tests (no live credentials)

- `npm run check`: JavaScript and ESM syntax checks on API, UI, admin, and both Netlify Function adapters.
- `npm test`: Node.js test suites covering authentication gates, admin RBAC, feature flag enforcement, user suspension, email/account features, AI request mocks, personal/official channel-choice behavior, structured Daily Brief generation, contact-memory isolation, chat history paging, security functions, Netlify /api adapter and scheduled-function metadata.
- Local HTTP smoke test: served `index.html`, `admin.html`, `public/downloads` and `/api?op=health`; verified the API returns a clear 503 for setup-dependent endpoints when DATABASE_URL and ENCRYPTION_KEY are missing.

**Status: 69/69 automated Node tests passed locally.** No actual Netlify deploy, Neon transaction, Cloudflare inference or real WhatsApp/Instagram message send was possible without your production accounts and test numbers. Do not consider the project fully production verified.

## Manual production acceptance

1. Deploy to Netlify from GitHub and confirm `api` and `daily-brief` appear in the Netlify Functions page.
2. `/api?op=health` returns expected configuration values.
3. Registration, login and persistent knowledge settings succeed against Neon.
4. Member cannot call admin endpoints; promoted admin can manage feature flags and users.
5. Global OFF blocks companion polling/auto replies in backend, not only UI.
6. Each test user can connect their own Cloudflare Account ID and test the configured model.
7. AI coaching lessons persist and affect later answers.
8. Real WhatsApp and Instagram test accounts receive a response; confirm actual send, not just queued status.
9. The Daily Brief `Run now` test logs expected counts and can generate a user's report.
10. Test rate limits, backups, privacy policy, user-data deletion workflow, cancellation and alerts before accepting paying customers.

This repack preserves the **Admin Portal** and both **Personal (default)** / **Official (optional)** messaging methods.
