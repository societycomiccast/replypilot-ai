# Security and privacy notes — Read before public launch

## Included safeguards

- User-scoped SQL queries, per-user workspace records, server-side sessions and HttpOnly cookies (`SameSite=Strict`, `Secure` on HTTPS).
- Scrypt + random salt password hashing. Login rate limiting by email (10 attempts/15 minutes).
- AES-256-GCM encryption of saved Cloudflare/Meta secrets; `ENCRYPTION_KEY` must stay in Netlify environment variables.
- Companion access keys generated randomly, represented as SHA-256 hashes in Postgres, displayed once and rotatable.
- Meta webhooks require a unique callback key and HMAC-SHA256 signature from Meta App Secret. Verification challenge uses a distinct token.
- Cloudflare API calls execute only on the server, using allowlisted models and the user-provided Account ID/token.
- Each auto-reply requires a user-level AI switch, channel switch and optional contact allowlist; human takeover overrides it.
- Idempotent inbound message external IDs and unique outbound responses per inbound message.
- CSP, frame denial, no-store API responses, origin checking for browser writes.

## Additional work required before a commercial public SaaS

This is a deployable product foundation, not security-audited public SaaS. Before soliciting customers, add **email ownership verification**, password recovery and account deletion, admin controls, signup abuse throttling and CAPTCHA/bot protection, monitoring, error tracking, database backups, data retention/deletion controls, privacy policy/terms and proper consent to process incoming DMs.

### Hosting and processing

- Cloudflare will receive user/customer messages (prompts) for AI inference. Users should have a data-processing/privacy basis for this.
- Netlify Functions and Neon store inbound/outbound message data. Consider retention and region requirements.
- If encryption key is rotated without re-encrypting stored credentials, tokens become unrecoverable.
- The Netlify project owner controls the master encryption key and database and can technically access data. This is **encryption at rest**, not end-to-end encryption.
- A client may keep a local file containing WhatsApp/Instagram login session credentials. Protect the Windows user account and local disk.

### Messaging-specific issues

- Official Meta API credentials can expire or be revoked; inspect delivery status and refresh as appropriate.
- Sending via unofficial clients can violate platform terms and cause account restrictions.
- Serverless in-request webhook processing is not a durable asynchronous queue; transient errors may require a manual retry. For significant volume, deploy a durable queue/worker and delivery reconciliation.
- Provider acknowledgement proves the provider accepted the message, not that the recipient read it.

### Do not do these

- Do not use valuable or personal accounts for first tests.
- Do not commit `.env`, `auth/`, API tokens or access keys to GitHub.
- Do not expose your companion on public ports or disable security software to get around work-device restrictions.
- Do not enable public signup for a paid SaaS without governance, legal documents, authentication hardening and monitoring.
