# Windows v1.8 update

The Windows helper now opens a local web dashboard at `http://127.0.0.1:8799`, with Start WhatsApp, Start Instagram, Start both, scannable WhatsApp QR and Instagram login fields. See [LOCAL-WINDOWS-CONNECTION-MANAGER.md](LOCAL-WINDOWS-CONNECTION-MANAGER.md).

---

# ReplyPilot v1.7 - One Windows Helper, Pair from the Website

WhatsApp QR and Instagram account login are now shown on the **main ReplyPilot Connections page** once their Windows companion process is running. Both are not maintained by Netlify alone. The helper opens your deployment in a browser automatically after selecting WhatsApp, Instagram or Both.

See [Complete v1.7 Setup](ON-PAGE-WHATSAPP-INSTAGRAM.md).

# Windows companion — one ZIP for WhatsApp, Instagram or Both

This is the **one-download** version of ReplyPilot's optional personal-account connectors. It integrates with the existing Netlify dashboard and Admin Portal; it does **not** run the website locally. No Docker, WSL or Ollama is needed.

## Download once

From your deployed ReplyPilot site, open **Connections & setup → Step 3: Connect your messages**, then click **Download one Windows helper ZIP**. This downloads `ReplyPilot-Windows-All-in-One.zip` for the two unofficial personal-account integrations. Extract the ZIP fully; do **not** run scripts from the ZIP preview.

You can also build the file from the source repo with `python scripts/build-windows-bundle.py` if you are the app maintainer. Never bundle your own `.env`, saved account sessions, `auth/`, `node_modules/` or `.venv/` folders.

## Before starting

1. Sign into your ReplyPilot website (Netlify).
2. Under WhatsApp and Instagram, select **Personal / Companion** only for the channel(s) you want, check **Enable this channel** and click Save separately for each selected channel. Official Meta API remains optional per channel.
3. Click **Generate / rotate companion key** just **once**. Copy the **Cloud API URL** (`https://your-site.netlify.app/api`) and **64-character key**; keep the key private. Rotating it invalidates previous helpers.
4. Extract the ZIP into its own Windows folder, and double-click **`START-REPLYPILOT-WINDOWS.bat`**.
5. Choose a mode from the menu:

| Choice | Starts | Needs on the PC |
| --- | --- | --- |
| `1` | WhatsApp only | Node.js 22+ and npm |
| `2` | Instagram only | Python 3.11+ with venv and pip |
| `3` | WhatsApp **and** Instagram | Both Node.js and Python |
| `4` | Update connection URL and key | One of Node.js or Python |
| `5` | Check prerequisites | None (displays both status checks) |

First launch prompts for the Cloud API URL and key **once** and saves one `.env` at the extracted folder's root. It is read by both integrations, and the two channels store their local sessions in separate `integrations/whatsapp/auth` and `integrations/instagram/auth` directories.

## Running each connection

**WhatsApp** (mode 1 or 3): The helper installs its npm packages on its first launch, then opens a QR pairing flow in its own terminal window. In WhatsApp, open **Linked devices → Link a device** and scan it. Only incoming one-to-one text messages are processed in this beta.

**Instagram** (mode 2 or 3): The helper creates a Python `.venv` and installs requirements on first launch. Instagram login happens **only in the local terminal**. Complete a security check if Instagram requires one. New one-to-one text DMs are checked periodically (not instant push).

**Both** (mode 3): One launcher starts *two separate console windows* on the same Windows PC, one for each channel. They use the same cloud URL/key but independent sessions. Both windows and your PC must remain on and connected for messages to flow. Do not start the same channel twice simultaneously.

## Testing and stopping

- Start in **Pilot Mode** with secondary accounts. Test the Cloudflare Playground before enabling live AI.
- After the message appears in the inbox, use **Allow sender** in Pilot Mode and send a **fresh** DM. Check the recipient app, not only the dashboard's Sent/Queued label.
- To stop, press **Ctrl+C** in the WhatsApp/Instagram window or close it. Closing only the launcher menu does not close already running connectors.
- To change the cloud URL/key, choose menu **4**, then restart the channel windows. Your saved `auth/` sessions remain local.
- If your PC's policies prohibit Node/Python or unofficial messaging automation, do not bypass them; use an allowed machine or supported connection method instead.

## Important limitations

- **No guarantee of live outgoing delivery** without testing your accounts. Logged-in status in the dashboard is not a delivery receipt.
- Personal-account integrations use unofficial access and can fail because of API changes, login challenges, rate limits or account restrictions, and may violate platform terms.
- Cloudflare handles the LLM; **Netlify cannot keep a persistent QR/login session alive**. When the helper PC is sleeping or shut down, inbound/outbound personal messaging stops.
- Do not share or commit `.env`, `auth/`, or your local session files. Never provide Instagram passwords on the Netlify site.
- An all-in-one ZIP is **not** a standalone executable: chosen channels still install their open-source runtime packages on first launch.
