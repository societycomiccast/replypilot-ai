# Windows v1.8 connection UI

Pair or log in on the *local* Windows companion page `http://127.0.0.1:8799`, which appears when you run the new ZIP. The live Netlify website still holds connection mode selection, companion key, messages and AI features. Read [LOCAL-WINDOWS-CONNECTION-MANAGER.md](LOCAL-WINDOWS-CONNECTION-MANAGER.md).

---

# v1.7 browser pairing update

Personal WhatsApp QR and Instagram username/password/optional 2FA input now appear directly on the authenticated **Connections** page. Windows companion still required; Meta APIs optional. Credentials are browser-encrypted to the local Instagram companion; the cloud never receives plaintext. Read [setup](ON-PAGE-WHATSAPP-INSTAGRAM.md).

# Connect WhatsApp and Instagram

ReplyPilot Cloud defaults to companion-based personal accounts (no official Meta APIs). Official Meta webhooks are an opt-in alternative for supported business accounts. Each user configures their own channels after signup.

## Choice A — Personal accounts WITHOUT official Meta APIs (DEFAULT)

This is preselected for both platforms. The choice is per user **and per platform**. It requires no Meta Developer configuration, but it needs a continuously running, separately hosted companion. The Netlify dashboard cannot remain logged into personal WhatsApp/Instagram accounts by itself.

1. Select **Personal WhatsApp · QR code** and/or **Personal Instagram · account login** (already selected).
2. Enable and save your desired channel(s).
3. Generate one workspace companion key. Download the **single all-in-one Windows companion ZIP** from **Connections & setup**.
4. On a permitted Windows PC, extract that one ZIP and double-click **START-REPLYPILOT-WINDOWS.bat**. Choose **1 WhatsApp**, **2 Instagram**, or **3 Both**. It prompts for the Cloud API URL and key once. WhatsApp pairs via QR; Instagram authenticates in a separate local terminal.
5. Keep each selected connector running. Test a fresh incoming message and then auto-reply in Pilot Mode. See `NO-META-API-QUICKSTART.md` for complete steps.

Unapproved access can cause account challenges, bans, blocked sending, or library breakage. **No unrestricted 24/7 cloud-only personal-account mode is shipped.**

## Choice B — Official Meta APIs (OPTIONAL / USER OPT-IN)

Only follow this section if a user deliberately selects Official Meta API for a channel. It is not required for a Cloudflare connection or personal-account setup.

### WhatsApp Business Platform

1. In your Meta developer app, configure WhatsApp Business Platform/Cloud API for your business, phone number and business portfolio. Complete any applicable access, business verification and messaging-template requirements.
2. Obtain the **Phone Number ID**, a valid WhatsApp API **access token** and your **Meta App Secret**. You are responsible for token expiry and permissions.
3. In ReplyPilot → **Connections & setup → WhatsApp**, select **Official WhatsApp Cloud API**. Enter the three credentials, enable the channel and Save.
4. ReplyPilot displays a unique **Callback URL** and **Verify Token**. Enter both in Meta Webhooks configuration for your WhatsApp app. Subscribe to the relevant incoming message events.
5. Send a message from a different number. Check ReplyPilot Conversations. With global AI on, Pilot Mode rules satisfied and a valid Cloudflare connection, the server sends a response to `https://graph.facebook.com/v27.0/<PHONE_NUMBER_ID>/messages`.
6. Watch Activity log and send status; Meta can reject messages outside supported conversation windows or with invalid permissions.

Only **text messages** are handled in this release. WhatsApp templates, proactive sends, rich media and group automation are not included. Meta controls permissible sending and pricing.

### Instagram Professional Messaging API

1. Your Instagram account must be **Professional (Business or Creator)** with the correct API product/permissions. Ordinary personal Instagram accounts cannot use the official messaging route as-is.
2. Set up **Instagram API with Instagram Login** in Meta Developer. Required messaging access includes `instagram_business_manage_messages`; permissions/app review depend on your use case.
3. Obtain the **Instagram Professional Account ID**, valid Instagram messaging token and **Meta App Secret**.
4. In ReplyPilot → **Connections & setup → Instagram**, select **Official Instagram Messaging API**, enter these values, enable and Save.
5. Enter the generated Callback URL and Verify Token into your Meta app webhook settings; subscribe to incoming messaging events.
6. Have another account send you a new text DM. ReplyPilot verifies the webhook signature and routes responses via `https://graph.instagram.com/v27.0/<IG_ACCOUNT_ID>/messages`.

Current design handles text DMs and user-initiated conversations. Instagram may require app review and Meta's response-window policies; you cannot freely cold-message users. Webhook event schemas change: validate the live response before trusting a public rollout.

**Important:** Merely saving API tokens does not prove a channel is connected. Successful connection is indicated by an actual webhook event and then a confirmed outgoing send.

## First test of either mode

- Verify Cloudflare using AI Playground (a real inference request but no DM).
- Keep **Pilot Mode ON** and global auto-reply **OFF** until you can see incoming messages.
- Send a text DM from another account, confirm it appears in the inbox.
- Click **Allow sender**, turn on global AI and send a *new* text DM.
- If an outgoing message is **Queued**, it has not been delivered yet. If it is **Sent**, the provider or companion accepted it. If **Failed**, open the error details and correct the underlying issue.
- Use **Human takeover** to suppress AI responses while an operator is replying.

**Windows all-in-one helper guide:** [WINDOWS-COMPANION.md](WINDOWS-COMPANION.md).
