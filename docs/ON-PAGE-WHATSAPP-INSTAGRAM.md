# ReplyPilot Cloud v1.7 - WhatsApp QR and Instagram Login on the Connections Page

## What changed

The Connections page has a live WhatsApp QR scanner panel and a personal Instagram login form. You no longer need to read a QR from a console or type an Instagram password into a terminal. Both personal account workflows are controlled from your existing ReplyPilot browser dashboard, while one small Windows helper stays online.

**Important:** This is not a browser-only messaging client. Netlify Functions do not keep personal WhatsApp Web / Instagram sessions connected indefinitely. The companion still runs locally (or on another permitted always-on machine). Official Meta APIs remain optional per channel; they are not required for the personal integrations.

## Upgrade from Netlify v1.6.1

1. Back up the GitHub repository and the old companion's `.env` and any `integrations/*/auth/` directories in a secure location.
2. Upload the contents of this v1.7 release into **the same GitHub repository root** that Netlify already deploys. Replace existing files rather than creating an extra parent directory. Keep `package.json`, `netlify.toml`, `public/`, `api/`, `lib/`, `companion/`, `scripts/`, and `netlify/` at the root.
3. Preserve your existing Netlify `DATABASE_URL`, `ENCRYPTION_KEY`, and `APP_URL`. Do not make a new Neon database or regenerate the encryption key.
4. Verify the Netlify build is successful. `https://YOUR-SITE.netlify.app/api?op=health` should report `version: 1.7.0`.
5. Open **Connections**, select Personal for each wanted channel, toggle Enable, and click the corresponding **Save** button.
6. Download the **one updated Windows helper ZIP** from Connections and extract it into a *new* folder. Node 22+ is required for WhatsApp, Python 3.11+ for Instagram, and both for both channels. Docker is not required.
7. In Connections, generate a **new companion key** if the old one may have been exposed. It is only shown once. Enter your cloud API URL and this key using the Windows launcher option 4. Do not share the key or place it in public screenshots.
8. Run the launcher and select WhatsApp, Instagram or Both. It automatically opens the main ReplyPilot Connections page (sign in first). Keep the connector console(s) and PC running.
9. **WhatsApp:** On the Connections page a scannable QR appears under WhatsApp when the helper requests pairing. On the WhatsApp phone, open **Linked devices > Link a device** and scan the QR. If the existing auth state was copied over, the account may link silently without showing a new QR.
10. **Instagram:** On the Connections page the Instagram username, password, optional 2FA and Sign in button appear when the Python helper is running and advertising a fresh public key. Sign in here. Complete any Instagram security challenge in the Instagram app if requested. Avoid repeated login attempts.
11. Use secondary accounts first. Send a new message from another account; verify it appears in the inbox and any reply is really received on the recipient device. Queued does not mean delivered. Pilot Mode, AI ON, and channel settings still apply.

## Privacy and limitations

- WhatsApp QR payloads are encrypted at rest and returned only to the signed-in workspace owner while fresh. A QR should expire after about 75 seconds; the helper can publish the next QR.
- Instagram passwords and 2FA codes are encrypted **in the browser** using a fresh public key from the local helper (RSA-OAEP + AES-GCM). Netlify transfers only a short-lived encrypted envelope, which the helper claims once and decrypts locally. The cloud database does not save the password or plaintext 2FA code. The local Instagram session is stored in the companion's `integrations/instagram/auth/` directory.
- As with any web app, only type credentials on a trustworthy HTTPS ReplyPilot deployment, and safeguard the machine and source code; a compromised site could still capture what you type before encryption.
- Companion keys grant access to that workspace's messaging bridge. Treat them as secrets and rotate after any accidental exposure.
- The unofficial clients may be blocked, challenged, disconnect or result in account restrictions under platform rules. Do not rely on guaranteed continuous availability.
- Netlify billing, Neon usage and Cloudflare AI free allowances have limits; a free cloud plan does not mean infinite messages.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| WhatsApp says Helper offline | Enable and Save Personal WhatsApp; start the new Windows WhatsApp helper; verify Cloud API URL/key and network. |
| No WhatsApp QR | If the app is already linked, the status will show Connected, not a QR; otherwise verify helper console and refresh status. QR may have expired. |
| Instagram login form doesn't appear | Enable and Save Personal Instagram, install Python dependencies and start Instagram helper; wait for Login ready. |
| Login failed | Confirm account credentials, optional 2FA, and Instagram security challenges. The helper prints only error types. |
| Messages appear but replies don't | Check the global AI switch, channel enabled, Pilot Mode allowlist, Cloudflare inference test, and activity log for delivery errors. |
| New deployment shows old design | Make sure `public/index.html`, `public/app.js`, `public/styles.css`, backend and unified ZIP were all updated in the same GitHub commit. Refresh browser cache. |
| `401 Companion key revoked` | Generate new companion key and update the helper's `.env` through launcher option 4. Stop and restart old connector windows. |

## Admin Portal

The existing Admin Portal at `/admin.html`, feature flags, user management and Daily Brief remain part of v1.7. This upgrade does not require a new administrator account or new storage secrets.

## Verification status

The repository runs automated tests for request validation, workspace authorization, temporary QR storage, queued encrypted Instagram logins, one-time command retrieval, and existing app functionality. The browser-to-Python encryption format has been verified using a local cross-language test. Real Netlify deployment, physical WhatsApp QR scans, Instagram authentication and live message delivery are **not** verified by these automated tests; test those with secondary accounts on your machine.
