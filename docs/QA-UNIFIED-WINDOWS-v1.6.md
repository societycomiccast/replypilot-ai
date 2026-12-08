# QA — ReplyPilot Netlify v1.6 Unified Windows Companion

## Verifications completed in the build environment

- `npm run check`: **passed** — backend, API wrapper, admin and frontend JavaScript syntax.
- `npm test`: **73 tests passed, zero failed** — authentication, admin feature flags, webhook/bridge service logic, Cloudflare AI request handling with mocks, message history, memory, daily briefs, Netlify wrapper, and the new one-ZIP companion tests.
- `node --check` for the WhatsApp connector and Node setup script: **passed**.
- Python AST syntax parsing for Instagram connector and Python setup: **passed**.
- Verified the published static download contains exactly **one ZIP** and that it contains a common launcher, both integrations and setup/runtime scripts; ZIP does **not** contain `.env`, credentials, saved sessions or dependencies.
- Tested one-time shared `.env` creation with **Node.js** and separately with **Python** using synthetic test keys and URLs; invalid values rejected by the Node setup.
- Checked frontend controls still default to personal/companion while official Meta methods remain independently available, and Admin Portal/API authorization tests still pass.

## Not verified here

- Launching `.bat` files under an actual Windows PC. The build environment is Linux; Windows file associations and installed runtime paths can differ.
- Installing the third-party WhatsApp/Instagram libraries on a specific customer PC and pairing actual accounts.
- Real incoming WhatsApp/Instagram events, Cloudflare inference using production credentials, and real outgoing messaging delivery.
- Live Netlify deployment with production Neon credentials; end-to-end cloud deployment and security should be retested using an actual staging environment.

## Recommended final field acceptance

1. Extract all files on Windows; open `START-REPLYPILOT-WINDOWS.bat`.
2. Test `[5] Check installed requirements` with WhatsApp-only, Instagram-only, and Both system configurations.
3. Configure a staging Netlify `/api` URL and a newly generated companion key. Verify only one `.env` is written in the helper root.
4. Test `[1] WhatsApp only`, `[2] Instagram only`, and `[3] Both`, each against secondary/test accounts.
5. Confirm two independent connector windows when Both is selected, and verify no connector runs for an unselected channel.
6. Generate a new DM, check inbound, AI response, outbox lease/ack, and actual recipient delivery for each channel.
7. Stop both consoles, then verify Netlify remains accessible while personal-message syncing stops. Rotate the key and verify the old one no longer works.
8. Check Admin feature flags and suspended accounts stop bridge requests as expected.

**Safety:** Unofficial integrations can lead to security challenges, disconnection and account restrictions. Do not deploy to an important production personal account without testing and policy review.
