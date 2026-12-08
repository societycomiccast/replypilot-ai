REPLYPILOT WINDOWS LOCAL CONNECTION MANAGER - v1.8
===================================================

WHAT CHANGED
The old console menu has been replaced by a LOCAL browser control dashboard.
It opens at http://127.0.0.1:8799 on your Windows PC.

The startup error:  ... was unexpected at this time.
was caused by unescaped parentheses inside Windows BAT conditional blocks.
The new launcher avoids that parsing bug entirely.

SETUP
1. Extract the full ZIP to a normal Windows folder.
2. Keep Node.js 22+ installed or available on PATH; for Instagram also install Python 3.11+.
3. Double-click START-REPLYPILOT-WINDOWS.bat.
4. Open http://127.0.0.1:8799 if the browser does not open automatically.
5. In Netlify ReplyPilot > Connections, enable Personal WhatsApp and/or Instagram and Save.
6. Copy Cloud API URL and the 64-character companion key from your Netlify website.
7. Enter these values on the local dashboard and click Save connection.
8. Click Start WhatsApp, Start Instagram or Start both.
9. WhatsApp: scan the LOCAL dashboard QR via WhatsApp > Linked Devices.
10. Instagram: enter login details in the LOCAL dashboard, not the cloud website.
11. For the first launch, allow npm/pip to install packages from the Internet.
12. Keep this terminal and your PC powered on for continuous messages.

STATUS
The local UI uses live companion events to display QR, Connected, Login required,
Disconnected or Error. A saved cloud account is not treated as a real live connection.

SECURITY
The local dashboard binds to 127.0.0.1 only, not a public server.
Instagram login fields are passed directly to the local Python client and never to Netlify.
The companion key and session files stay in this folder: DO NOT upload .env or auth files.
If your companion key was visible in a screenshot, rotate it in Netlify and update locally.
Personal-account automations are unofficial and carry account restriction risk.
Test using secondary accounts. Docker and Ollama are not required.

LIMITATION
Netlify hosts the SaaS dashboard, user accounts, Cloudflare AI and Admin Portal,
while this Windows control manager maintains personal messaging sessions. If this PC
is off or Windows blocks Node/Python, these sessions cannot run from Netlify alone.
