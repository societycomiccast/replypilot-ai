/**
 * Netlify Scheduled Function: run the small-workspace Daily Brief pilot.
 * Scheduled functions cannot be called directly over a public URL.
 * Runs once per day at 18:30 UTC (00:00 Asia/Kolkata the next day).
 * Netlify has a 30-second scheduled-function limit, so keep this bounded.
 */
import {databaseConfigured, ensureSchema} from '../../lib/db.js';
import {runDailyCron} from '../../lib/insights.js';

export default async function dailyBrief() {
  if (!databaseConfigured() || !/^[0-9a-f]{64}$/i.test(process.env.ENCRYPTION_KEY || '')) {
    console.error('ReplyPilot Daily Brief skipped: DATABASE_URL or ENCRYPTION_KEY is missing.');
    return;
  }
  try {
    await ensureSchema();
    // This is a small beta scheduler, not an arbitrary-scale job queue.
    const result = await runDailyCron({limit:2});
    console.log('ReplyPilot Daily Brief result:', {
      attempted:result.attempted,
      completed:result.completed,
      failed:result.failed,
      capacityPerRun:result.capacityPerRun
    });
  } catch (error) {
    console.error('ReplyPilot Daily Brief failed:', String(error?.message || error).slice(0,180));
    throw error;
  }
}

export const config = {schedule:'30 18 * * *'};
