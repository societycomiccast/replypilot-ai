# ReplyPilot Cloud v1.2.0 — Admin Console release

## Added

- Separate responsive `/admin.html` administration portal for authorized admins.
- Global feature flags and per-user overrides, covering WhatsApp, Instagram and each Personal/Official connection method.
- Server-side enforcement of flags in messaging ingest, replies, companion polling and channel configuration.
- Account suspension with session revocation and channel disablement.
- User metadata/stats, recent significant events and administrator audit records with required reasons.
- Operator-only scripts for creation of an initial admin or promotion of an existing account after password verification.
- Automatic forward-only schema upgrade; existing v1.1 Neon data is preserved when using the same database.

## What is intentionally unchanged

- User Cloudflare credentials remain encrypted and are not surfaced to administrators.
- Personal WhatsApp QR and personal Instagram login remain the default; official Meta APIs are optional per channel.
- Personal messaging companions still need an always-on Windows computer/server; Vercel alone does not replace this requirement.

## QA

Run `npm test` and `npm run check`. The tests cover admin access-denied behavior, flag precedence, method-specific enforcement, suspensions, audit writes and the original non-admin features. These tests do not demonstrate real-world message delivery or a verified Vercel deployment.
