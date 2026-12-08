REPLYPILOT AI - SINGLE WINDOWS HELPER ZIP (WhatsApp + Instagram)
=============================================================
Version 1.7 | Personal-account mode | Docker not required

WHAT IS INSIDE?
This ZIP contains BOTH unofficial client integrations. You can run WhatsApp
only, Instagram only, or both together using ONE launcher and ONE companion key.
The same ZIP can be reused; you do not need two downloads.

BEFORE STARTING
1. Deploy/visit your ReplyPilot cloud website (Netlify or compatible host).
2. Connections & setup: choose "Personal / Companion" for the channel(s)
   you want; enable each channel and click Save for it.
3. On the page, click "Generate / rotate companion key" ONCE. Copy both:
     - Cloud API URL (example https://your-site.netlify.app/api)
     - 64-character companion key (shown only once)
4. Extract ALL files in this ZIP to a normal Windows folder. Do NOT run
   the BAT file from inside the ZIP preview in File Explorer.
5. Double-click START-REPLYPILOT-WINDOWS.bat.
6. Choose [1] WhatsApp only, [2] Instagram only, or [3] BOTH.
7. On the first launch, enter the Cloud API URL + companion key ONCE.
   The shared configuration is written to .env in THIS extracted folder.
8. The launcher opens the ReplyPilot Connections page in your browser.
   WhatsApp: the QR appears ON THE WEB PAGE; scan it using WhatsApp > Linked devices.
   Instagram: enter username, password and optional 2FA ON THE WEB PAGE.
   Login fields are encrypted in the browser to the local Python companion key;
   Netlify receives only an encrypted short-lived login command.
9. Keep the channel console window(s) and your Windows PC running.

RUNTIME REQUIREMENTS
- WhatsApp only : Node.js 22 or newer + npm (no Python needed)
- Instagram only: Python 3.11 or newer + pip/venv (no Node.js needed)
- Both          : Node.js 22+ AND Python 3.11+
- All modes     : Internet access; no Docker, WSL, Ollama or local GPU

Menu [5] checks installed runtimes. First run installs necessary channel
packages using npm or pip, which requires Internet access. Python runs in
its own .venv folder so it does not change global Python packages.

TO STOP
Press Ctrl+C in each active WhatsApp/Instagram console or close it.
Closing the MENU window alone does not stop already running connectors.

TO UPDATE CLOUD URL/KEY
Open START-REPLYPILOT-WINDOWS.bat, choose [4], then restart any running
connector consoles. Rotating the key on the website revokes the old one.

SAFE TESTING
- Turn on Global AI auto-replies, channel toggles, and enable a sender in
  Pilot Mode. Test with secondary accounts and newly arriving messages.
- Incoming messages appearing in ReplyPilot do not guarantee a reply was sent.
- Check the actual recipient app for outbound delivery.
- Never upload .env, auth/, node_modules/, or .venv/ to GitHub/Netlify.
- Unofficial account access can violate platform terms, trigger challenges,
  or result in restrictions/bans. No guaranteed 24/7 reliability.
- The PC must be awake and online for personal-account automation.

This is a beta integration, not a Meta-supported messaging client.
The Windows companion must stay running. Cloud-only WhatsApp Web or private Instagram
login is not implemented. Use a secondary account during testing.
