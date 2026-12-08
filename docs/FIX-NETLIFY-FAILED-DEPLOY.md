# Fix: Netlify tests/connection-choice.test.mjs:51 fails after v1.6 upgrade

## Why it happened

GitHub browser uploads **merge files** into a repository; they do not remove files that existed in a prior version. The v1.5 repository may still contain:

- `public/downloads/ReplyPilot-Instagram-Windows.zip`
- `public/downloads/ReplyPilot-WhatsApp-Windows.zip`
- an outdated `public/index.html` with two separate download links.

The v1.6 test correctly rejects these so users see one unified Windows download.

## Reliable repair: GitHub Desktop (recommended)

1. Download and extract **ReplyPilot-Netlify-v1.6.1-Deploy-Fix.zip**.
2. In GitHub Desktop, open your existing ReplyPilot repository and select **Repository > Show in Explorer**.
3. Make a backup of any custom code you need to keep. **Do not copy local `.env` files, credentials, user sessions, or the `.git` directory.**
4. Copy the **contents** of the extracted `ReplyPilot-Netlify-v1.6.1-Deploy-Fix/` into the repo root, replacing matching application files.
5. Delete these *two exact paths* in the repo if present:
   - `public/downloads/ReplyPilot-Instagram-Windows.zip`
   - `public/downloads/ReplyPilot-WhatsApp-Windows.zip`
6. Make sure `public/index.html` includes `/downloads/ReplyPilot-Windows-All-in-One.zip` **and no link to the old files**.
7. In GitHub Desktop, review the added/modified/deleted files, commit `Fix Netlify unified Windows helper deployment`, and **Push origin**.
8. Netlify deploys from the Git commit. On **Deploys**, select the latest deployment and check whether the build passed.

### Alternative: fix using GitHub's web UI

1. In the existing repository browse to `public/downloads`.
2. Delete the old Instagram ZIP and old WhatsApp ZIP separately; commit each deletion.
3. Replace `public/index.html` with the file from v1.6.1, and upload the **unified** `public/downloads/ReplyPilot-Windows-All-in-One.zip`.
4. Update `netlify.toml` and upload `scripts/prepare-netlify.mjs` (optional extra protection against future leftover files).
5. Commit changes to the `main` branch and check Netlify **Deploys**.

**Do not remove or disable the failing test**: it identifies the real mismatch.

## What v1.6.1 changes

The build command now executes `npm run prepare:site` before validation. This removes only the two known obsolete Windows ZIPs from the Netlify build output, then checks that:

- The published folder contains exactly one ZIP.
- `public/index.html` links to that ZIP only.
- The unified app still exposes WhatsApp only, Instagram only and both options.

If a stale HTML page is still in GitHub, it fails with a clear message identifying `public/index.html` rather than silently shipping an incorrect page.

## Local verification (optional)

Open a terminal in the project root (Node.js 22+), then run:

```
npm run prepare:site
npm run check
npm test
```

Expected: **73 passing tests**, including the one-Windows-download test.

## Verify the deployed website

- Open `https://YOUR-SITE.netlify.app` > Connections.
- Confirm **one** download: `ReplyPilot-Windows-All-in-One.zip`.
- Open `https://YOUR-SITE.netlify.app/downloads/ReplyPilot-Windows-All-in-One.zip`: it should return the ZIP download.
- Open `https://YOUR-SITE.netlify.app/admin.html` and sign in with your existing administrator account.

No database migration or new encryption key is needed. Keep Netlify's `DATABASE_URL`, `ENCRYPTION_KEY` and `APP_URL` unchanged. This build fix does not confirm live WhatsApp/Instagram delivery.
