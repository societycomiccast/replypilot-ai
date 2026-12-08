# v1.2 verification checklist

Automated checks:

```bash
npm install
npm run check
npm test
```

Suggested real-world validation before a public release:

1. Deploy v1.2 to a Vercel staging project with a **copy** of your Neon database. Confirm `/api?op=health` reports database and encryption configured.
2. Create an admin using the CLI, log in and open `/admin.html`. A normal user must receive HTTP 403 from all `/api?op=admin-*` endpoints.
3. Admin toggles WhatsApp OFF, then a member tries to enable WhatsApp. Server must reject the request; audit entry must name the action.
4. Switch OFF **WhatsApp Personal** while WhatsApp Official stays ON, and verify the companion is refused while optional official setup remains available.
5. Repeat with Instagram Personal vs Instagram Official independently.
6. Switch OFF AI auto-replies, send a new incoming message and ensure no AI reply is sent. Pending AI outbox jobs must not be handed out by companion polling.
7. Switch OFF manual replies; verify the user gets HTTP 403 for manual sends.
8. Suspend a test user: old cookie sessions and bridge key must stop working; resume should allow login but should not silently reactivate channels.
9. Verify admins cannot suspend themselves. Test per-user override with global ON and global OFF precedence.
10. Test cloud UI at 1440px, tablet and phone widths; verify the user detail panel and confirmation dialog controls.
11. Confirm audit exports contain only displayed event metadata, never DM bodies or credentials.
12. Finally test **actual** sending on secondary WhatsApp/Instagram accounts. Inspect delivery statuses; don't assume an AI-generated reply was delivered to a provider.

Automated mock tests are not substitutes for tests using your Vercel deployment, Cloudflare token, or personal account connectors.
