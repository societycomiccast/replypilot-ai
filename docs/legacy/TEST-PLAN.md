# Test report and live acceptance checklist

**Build:** ReplyPilot Cloud 1.1 / No-Meta-API-by-default / 2 December 2026

## Automated testing completed

- `node --check` for API handler, pipeline and browser JS.
- `node --test`: **30/30 automated tests passed in v1.1** on 2 December 2026, covering crypto/password encryption, Cloudflare REST request/response error handling, allowlisted model selection, prompt composition, Meta HMAC and payload parsing, Meta send payloads, automation guardrail eligibility, backend readiness and UI assets.
- v1.1 browser smoke testing was **not completed**: this environment blocks Chromium page navigation. Automated tests cover the default/optional connection selectors and self-service companion setup, but visual layout and clicking through the live hosted dashboard still need browser acceptance testing.

**Not tested in this environment:** Installing all npm dependencies from the package registry, Vercel-hosted deployment, real Neon database transactions, actual Cloudflare credentials/inference, official Meta webhook verification/delivery, live WhatsApp QR pairing, real Instagram login or outgoing DM delivery. These require accounts, environment variables and platform access unavailable here. **Do not treat unit tests as proof of live end-to-end delivery.**

## Acceptance checklist to run before enabling production auto-replies

| ID | Check | Expected result |
| --- | --- | --- |
| V01 | Open deployed `/api?op=health` | `database` and `encryption` true |
| V02 | Register User A | Success, cookie session, saved workspace |
| V03 | Register User B | Separate, empty workspace; User A messages not visible |
| V04 | Logout/login with correct and incorrect passwords | Valid login works; incorrect rejected; no plaintext password |
| C01 | Paste Cloudflare ID and token, click Test & Save | Real inference output returned, "configured" state saved |
| C02 | Use wrong Cloudflare token | Visible error, cannot falsely mark success |
| C03 | Exhaust Cloudflare daily limit | Visible error; no fake sent message |
| A01 | Save business knowledge; run AI Playground | Answer follows prompt; never sends real DM |
| A02 | Turn global AI off | Inbound logged, no reply generated |
| A03 | Pilot Mode ON; unknown sender | Inbound logged, auto-reply blocked with reason |
| A04 | Allow sender; send a new incoming DM | AI allowed if channel enabled and Cloudflare valid |
| A05 | Enable human takeover | No new automatic replies until resumed |
| W01 | OPTIONAL official WhatsApp webhook challenge | Correct verify token accepted; wrong rejected |
| W02 | Real WhatsApp inbound webhook with signed payload | Message stored, AI reply delivered via Meta API |
| W03 | Invalid HMAC/duplicate webhook | Invalid rejected; duplicate not double-replied |
| I01 | OPTIONAL official Instagram Professional webhook challenge | Verified after app permissions and Meta setup |
| I02 | Real IG text DM | Inbound received, permitted outbound send confirmed |
| B01 | Default personal mode; save without any Meta API credentials | Channel saves in companion mode; no Meta token required |
| B01b | Download Windows helper from live Vercel URL and run its first-launch setup | URL/key prompts work and .env is created locally |
| B01c | WhatsApp QR pair/Instagram local login on secondary account | Incoming from test account appears in inbox |
| B02 | Turn on global/channel AI, approve sender | Outgoing queued then Sent after companion acknowledgment |
| B03 | Disconnect PC internet | Outgoing remains Queued (not falsely Sent), then resolves on reconnection |
| B04 | Rotate bridge key | Old key rejected |
| M00 | Change WhatsApp mode without changing Instagram mode | Each channel is independent; official fields only appear on opt-in |
| M01 | Test UI at 390px, 768px, 1440px | No horizontal overflow, readable controls |

**Release gate:** Do not describe a messaging channel as "live verified" until W02 or I02 or B02 is confirmed using real test accounts. Before commercial operation, complete the hardening list in `docs/SECURITY.md`.
