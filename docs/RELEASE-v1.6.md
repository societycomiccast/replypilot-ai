# ReplyPilot Netlify v1.6 — Unified Windows Helper

## Change request delivered

The Connections screen previously exposed two downloads, one for WhatsApp and one for Instagram. It now publishes **one download ZIP** (`ReplyPilot-Windows-All-in-One.zip`) and a single Windows launcher (`START-REPLYPILOT-WINDOWS.bat`) with modes **WhatsApp only / Instagram only / Both**, a shared cloud URL/key setup, dependency checks, and separate connector process windows.

The default Personal connection methods and optional Official Meta API alternatives remain unchanged. Netlify dashboard, Neon database, Cloudflare AI, Daily Brief and Admin Portal remain included and have not been migrated or reset. No `DATABASE_URL` or `ENCRYPTION_KEY` change is required for an existing v1.5 deployment.

## Test coverage

The local Node backend/API tests and new bundle integrity/setup tests pass; Python setup is also tested. Runtime `.bat` execution on a real Windows PC, live pairing, Instagram login, and outbound delivery have not been verified in this environment. Test secondary accounts before public rollout.

## Upgrade and deploy

Replace the previous v1.5 Netlify source with the v1.6 source in GitHub (preserving live environment variables). Deploy through Netlify. Check that the Connections page has **exactly one Windows download** and that `/downloads/ReplyPilot-Windows-All-in-One.zip` returns a ZIP containing the launcher plus both integrations. Delete the obsolete `public/downloads/ReplyPilot-WhatsApp-Windows.zip` and `public/downloads/ReplyPilot-Instagram-Windows.zip` if they persist in your Git repository.

User instructions are in [WINDOWS-COMPANION.md](WINDOWS-COMPANION.md).
