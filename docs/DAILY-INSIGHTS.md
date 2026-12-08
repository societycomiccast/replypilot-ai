# Daily Brief on Netlify (v1.5)

The UI stores each tenant's timezone, opt-in for automatic summaries, and contact-memory preference in Neon. Reports use that tenant's configured Cloudflare Workers AI token and count toward their usage allowance. No default daily summary email is sent.

## Automatic schedule

The Netlify function `netlify/functions/daily-brief.mjs` runs at **18:30 UTC every day**, equivalent to **00:00 Asia/Kolkata** the next day, using `export const config = {schedule:'30 18 * * *'}`. The handler calls the existing `runDailyCron` logic to find opted-in users and generate a report for the **previous local date** in their selected timezone.

Netlify runs this as a **scheduled function**, not a public HTTP endpoint; therefore **`CRON_SECRET` is not required** on Netlify. In the Netlify dashboard, find **Functions > daily-brief** and use **Run now** for a controlled dry run. Scheduled functions are normally triggered only on **published production deployments**.

## Limitations

- Scheduled functions have a **30-second** runtime limit. Each Cloudflare inference has a 25-second request timeout. A slow response or many database queries can still time out.
- This adapter processes **up to two opted-in workspaces per scheduled execution**; it is a pilot, not an unlimited daily guarantee.
- If there are more active users or reports fail, people can manually generate their own Daily Brief from the UI. A production SaaS needs queued per-user jobs, retry/backoff, monitoring, and possibly a separate worker.
- Existing daily report processing examines at most 180 messages/30,000 characters for a day. The dashboard marks partial coverage.
- Reports are AI-generated and may be wrong; confirm facts and suggested knowledge-base edits before relying on them.

## Debugging

Check **Netlify > Functions > daily-brief > Logs** and **ReplyPilot > Daily Brief**. The logs show attempted/completed/failed counts without printing transcripts or Cloudflare tokens.
