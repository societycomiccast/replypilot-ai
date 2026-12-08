# One download for Windows — v1.6

**Download:** In ReplyPilot → Connections & setup, click **Download one Windows helper ZIP**. This gives `ReplyPilot-Windows-All-in-One.zip`.

**Run:** Extract it fully and double-click **`START-REPLYPILOT-WINDOWS.bat`**. Choose:

- **1:** WhatsApp only (Node.js 22+ required).
- **2:** Instagram only (Python 3.11+ required).
- **3:** Both at the same time (both runtimes required).
- **4:** Reconfigure the Cloud API URL/key.
- **5:** Verify runtime installation.

The key comes from ReplyPilot → **Generate / rotate companion key** after saving your personal-account channels. It is *not* your Cloudflare token. One URL and one key are used for both companion connectors. Instagram login and WhatsApp QR pairing still happen locally, and the computer and each terminal must remain on for messaging.

**Important:** This is **one ZIP download** containing code for both connectors, not a packaged Windows `.exe`. It installs packages on the first run and does not require Docker or Ollama. The unofficial connectors may cause account restrictions; use secondary accounts during testing.
