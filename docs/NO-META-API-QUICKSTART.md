# Quick start — personal WhatsApp & Instagram from one Windows ZIP

**Default mode:** existing personal accounts, no official Meta Developer app. Official APIs stay optional per channel, and Cloudflare Workers AI is configured separately in the website.

1. Open your **live Netlify ReplyPilot website** and sign in. In **Connections & setup**, connect your Cloudflare AI account and test AI responses.
2. Set **Personal WhatsApp** and/or **Personal Instagram** as your connection method. Check **Enable this channel** and click **Save** on each channel you want.
3. Click **Generate / rotate companion key** once. Copy the Cloud API URL and companion key (shown once, keep private).
4. Click **Download one Windows helper ZIP**. Extract `ReplyPilot-Windows-All-in-One.zip` on a permitted Windows PC.
5. Double-click **`START-REPLYPILOT-WINDOWS.bat`** and choose **1 WhatsApp**, **2 Instagram**, or **3 Both**. The first run asks for the URL/key once.
6. For WhatsApp, use QR pairing through Linked devices. For Instagram, log in locally in the terminal and complete any security challenge. Keep the selected channel terminal windows running.
7. Enable global AI replies and test a **fresh incoming DM** in Pilot Mode from a secondary account. Approve the sender and send a *new* DM; verify actual outgoing receipt in WhatsApp/Instagram.

| Mode | What Windows needs |
| --- | --- |
| WhatsApp only | Node.js 22+ and npm |
| Instagram only | Python 3.11+, pip and venv |
| Both | Node.js **and** Python |

No Docker, WSL or local Ollama is required. Running both channels in one ZIP does **not** make Netlify a persistent client host; the Windows PC must remain online, and unofficial integrations may face restrictions or bans.

See [WINDOWS-COMPANION.md](WINDOWS-COMPANION.md) for more detail, including stopping, reconnecting and security.
