# Release notes — v1.1 (personal-account-first)

- **Personal WhatsApp/Instagram connections are the default**, with no Meta Developer API setup required.
- **Official Meta APIs remain available only when a user chooses them**, independently for either channel. Existing official configurations are preserved unless the user deliberately switches and saves.
- The dashboard now provides **downloadable Windows companion ZIPs** (WhatsApp QR and Instagram local login), guided one-time URL/secret prompts, and explicit connectivity warnings.
- Default route is labeled clearly. Official credential fields are hidden until users select that mode.
- The setup checklist now counts a channel as connected only after an observed event/heartbeat, not simply after enabling the checkbox.
- The setup and help documents prioritize no-API onboarding while documenting optional official connections and account risks.
- No attempt is made to run always-on personal messaging sessions inside Vercel functions. Cloudflare provides model inference only.

## Release status

Source and static UI tests are run locally; real Vercel/Neon/Cloudflare/WhatsApp/Instagram credentials were not provided and live delivery is **not verified**. Before public commercialization, complete the acceptance plan and security hardening.

---

## v1.0

Initial Vercel-deployable multi-tenant AI inbox with Cloudflare BYOK, Neon Postgres, optional unofficial companions and optional official API channel adapters.
