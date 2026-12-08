# ReplyPilot v1.8 - Windows Local Connection Manager

## Why the previous helper failed
The screenshot showed `... was unexpected at this time.` immediately after Node/Python checks. This is a Windows `cmd.exe` parser error: the v1.7 `RUN-WHATSAPP.bat` and `RUN-INSTAGRAM.bat` files printed unescaped parentheses from inside parenthesized conditional blocks, aborting execution before WhatsApp or Instagram could start. The v1.8 launcher avoids that pattern and replaces the console-only start menu with an actual local browser dashboard.

## Installation (no Docker)
1. Download the v1.8 **one Windows companion ZIP**, extract all files to a normal folder, such as `C:\ReplyPilot-Companion-v1.8`.
2. Install Node.js 22+ or use an approved portable Node.js distribution on PATH. For Instagram, Python 3.11+ with `venv` and `pip` must also be on PATH. Node.js is needed for the local dashboard even if using only Instagram.
3. Open your live ReplyPilot Netlify website > **Connections**. Choose and enable **Personal / Companion** for WhatsApp and/or Instagram and click **Save** on each selected channel.
4. If your companion key appeared in a screenshot, rotate it now. Copy the live site's **Cloud API URL** and new **Companion key**.
5. Double-click `START-REPLYPILOT-WINDOWS.bat`. Your browser should open `http://127.0.0.1:8799`. If not, type the address manually on the **same Windows PC**.
6. Paste the Cloud API URL and key into the **Cloud workspace connection** form. Click **Save connection**. The key is not shown again after saving.
7. Click **Check Node.js & Python**. Select **Start WhatsApp**, **Start Instagram**, or **Start both**. Wait while first-use dependencies install with npm and/or pip.
8. WhatsApp QR appears in the **local dashboard**. Scan from WhatsApp on your phone > Linked Devices > Link a device. If already paired, the previous session is restored automatically and no new QR is required.
9. Instagram login appears in the **local dashboard**. Enter username, password and optional 2FA code on your own PC. The credentials go directly to the local Python process, **not** through Netlify. Complete any challenge in the official Instagram app.
10. Status cards and per-channel logs display when a connection starts, fails, or is actually connected. Check messages and replies in the live Netlify ReplyPilot inbox.
11. Keep the launcher and Windows PC running to maintain personal-account messaging connections. Click Stop to stop a specific channel. Closing the browser tab alone does NOT stop the helper.

## Changing or migrating from v1.7
- Stop the old v1.7 helper windows first. Extract v1.8 into a **new folder**.
- Copy the old `.env` file and, if you want to preserve authenticated sessions, copy both `integrations/whatsapp/auth/` and `integrations/instagram/auth/` into matching folders under v1.8. Keep these folders private.
- The local control dashboard is **not** the multi-user cloud inbox; it is a connection manager that talks to the existing Netlify backend. Existing users, Admin Portal, Cloudflare AI, feature flags, conversation memory and Daily Brief are unchanged.
- Reusing a valid WhatsApp/Instagram session may show **Connected** immediately without showing a QR/login form. To pair a different account, stop the helper and follow platform logout/session reset instructions; back up the session safely before altering it.

## Troubleshooting
- `... was unexpected at this time.`: you are running the v1.7 helper or old BAT scripts. Extract and run the v1.8 top-level `START-REPLYPILOT-WINDOWS.bat`.
- `localhost refused to connect`: check the Windows terminal for Node.js startup errors; port 8799 may be in use. Stop older copies first.
- `Helper running` but no QR: WhatsApp might already be linked; read the channel log. If npm install fails, verify your Internet connection and approved Node/npm installation.
- `Instagram login button disabled`: start the Instagram process and allow its Python dependencies to finish installing first; then the form becomes available.
- Cloud errors 401/409: check the exact new 64-hex companion key, the saved Personal channel mode, enabled toggle, and global Admin feature flags. A green configuration badge does not prove live delivery.
- `pip` or `npm` blocked: contact your PC administrator or use an approved host. Do not bypass corporate software policies.
- Replies not received: verify incoming sync, AI ON, channel ON, Pilot Mode allowlist, valid Cloudflare inference, queued job ACK, and delivery in the recipient app.

## Security and limitations
The controller binds **only** to `127.0.0.1:8799` and uses per-launch local request tokens and request-origin checks. Instagram credentials are handled in memory by local processes and are not uploaded to Netlify by this local login workflow. The local Instagram library still saves session information under `integrations/instagram/auth`; the WhatsApp client saves linked-device credentials under its own `auth`. Do not publish `.env`, `auth`, `node_modules`, or `.venv` directories. The unofficial platform clients may be blocked or restricted. No guarantee of uninterrupted service or free hosting is made.

## What has and hasn't been verified
Static validation, local browser dashboard rendering, local API security tests, and existing app unit tests can run without real credentials. Real physical QR pairing, Instagram login/challenge, live Cloudflare inference, and actual message delivery require testing with your secondary accounts and cannot be confirmed from this package alone.
