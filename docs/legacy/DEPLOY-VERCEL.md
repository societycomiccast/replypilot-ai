# Detailed Vercel deployment guide

## 1. Prerequisites

- Vercel account and a GitHub repository. You can deploy from the Vercel CLI if you prefer, but Git import is easiest for updates.
- Cloudflare account for each user who wants their own AI inference.
- A Neon Postgres database for shared persistent user data. This is required; Vercel Functions' local filesystem is not persistent.
- A safe place to store `ENCRYPTION_KEY`. Losing it means previously encrypted Cloudflare and Meta credentials cannot be recovered without reconnecting users.

No local Docker installation is needed, and there is no need to deploy a separate Cloudflare Worker just to call Cloudflare Workers AI's REST API.

## 2. Upload project to GitHub

Unzip this project. In a **new private repository**, upload the contents of the extracted folder. You should see `package.json`, `vercel.json`, `api/`, `public/` and `lib/` at the root. GitHub can contain the `.env.example` template, but not any actual `.env` files or companion `auth/` folders. `.gitignore` is included.

## 3. Create the Vercel project

Vercel Dashboard → **Add New → Project → Import Git Repository** → select your repo → click Deploy. If Vercel asks for the Framework Preset, select **Other**. It should detect the `api/index.js` Web Handler and serve `/public` assets. Production functions run with Node.js; no Next.js build is required.

Initial deployment may show a **Deployment configuration** screen. That is intentional and protects you from accidental launch without storage or encryption.

## 4. Add the database

Vercel Dashboard → your project → **Storage** or Marketplace → **Neon** → add a Postgres database and connect it to the Vercel project. Neon returns a `postgresql://...` connection string. Add it as `DATABASE_URL` in the project settings if no variable by that exact name is injected. Enable SSL (`sslmode=require`).

ReplyPilot automatically creates the necessary `rp_*` tables when the first database-backed request is made. A compatible Neon/Postgres user with table-creation permission is required for the first run. No manual SQL editing is normally needed.

## 5. Add encryption key

PowerShell command to generate a fresh secret:

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
```

Copy only the **output** into `ENCRYPTION_KEY`. The value must be exactly 64 hex characters. Add to Vercel's **Environment Variables**, for Production and optionally Preview/Development. This is a private server variable, **not** a `NEXT_PUBLIC_` variable. Do not share it with end users. Store an offline backup securely.

Optional: set `APP_URL=https://<your-production-domain>` to keep companion API URLs and, if enabled, official Meta webhook callbacks consistent. Preview domains can change; prefer your stable production URL.

## 6. Redeploy and verify

Redeploy in Vercel to apply environment variables. Open:

`https://<your-project>.vercel.app/api?op=health`

Expected result is JSON indicating `configured.database: true` and `configured.encryption: true`. This only confirms the required variables exist, **not that Neon/Cloudflare are reachable**.

Open `/` and register your first workspace user. If database migration fails, check **Vercel → Functions → Logs**, and verify the Neon connection and table-creation permissions.

## 7. Each user's Cloudflare setup

Cloudflare dashboard → Workers AI → Use REST API → Create Workers AI API Token; copy Account ID (32 hex characters) and token. In ReplyPilot select model and use **Test & save Cloudflare**. The app performs a real inference call before encrypting and saving credentials. If testing fails, the token/account/model or free allowance may be the cause.

## 8. Message channels

Each channel starts in **Personal account (no Meta API)** mode. The user can enable and save that channel, generate a companion key and **download a Windows helper ZIP from the live dashboard**. QR/login happens on that helper, not on Vercel; the PC must remain online. If and only if the user explicitly selects **Official Meta API**, the Meta credential and webhook setup is required for that channel. Both methods may be mixed. See `docs/NO-META-API-QUICKSTART.md` and `docs/CONNECT-CHANNELS.md`.

## Deployment troubleshooting

| Symptom | Likely cause | What to do |
|---|---|---|
| Configuration screen | Missing `DATABASE_URL` or `ENCRYPTION_KEY` | Add in Vercel, redeploy |
| Login/signup 500/503 | Invalid Neon string / permissions / tables | View Vercel function logs, confirm `DATABASE_URL` |
| Cloudflare test fails | Wrong Account ID/token/model, quota exhausted | Check Workers AI REST API token and quota |
| Channel says saved but no DMs | Meta webhook subscription incomplete / companion offline | Inspect webhook/companion and Activity log |
| AI reply says Queued | Awaiting companion, not sent | Keep companion running and connected |
| AI reply says Failed | Provider refused, disconnected or token invalid | Review exact error in conversation, fix and retry |
| Personal account replies stop when PC sleeps | Companion runs locally | Keep the companion running on an approved device; official APIs are an optional alternative |

### Commercial deployments

Vercel Hobby is restricted to personal/non-commercial use. If you offer this as a paid service or for commercial activity, choose an eligible Vercel plan. Costs for Neon, Cloudflare and Meta messaging are separate and may apply.
