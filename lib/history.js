/* Seek pagination: stable under new messages and supports arbitrarily long conversations. */
import { query } from './db.js';
export const HISTORY_PAGE_SIZE = 60;
const invalid = () => Object.assign(new Error('Invalid history cursor.'),{status:400});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeHistoryCursor(message) {
  if(!message?.created_at || !uuid.test(message.id||'')) throw invalid();
  return Buffer.from(JSON.stringify([new Date(message.created_at).toISOString(),message.id]),'utf8').toString('base64url');
}
export function decodeHistoryCursor(raw) {
  if(raw==null || raw==='')return null;
  if(typeof raw!=='string'||raw.length>180||!/^[a-zA-Z0-9_-]+$/.test(raw)) throw invalid();
  let parts;
  try { parts=JSON.parse(Buffer.from(raw,'base64url').toString('utf8')); }catch { throw invalid(); }
  if(!Array.isArray(parts)||parts.length!==2||typeof parts[0]!=='string'||typeof parts[1]!=='string'||!uuid.test(parts[1])||!/^\d{4}-\d\d-\d\dT/.test(parts[0])||!Number.isFinite(Date.parse(parts[0])) || new Date(parts[0]).toISOString()!==parts[0]) throw invalid();
  return {createdAt:parts[0],id:parts[1]};
}
export async function getMessagePage(userId,threadId,rawCursor,exec=query) {
  const before=decodeHistoryCursor(rawCursor);
  // LIMIT + 1 allows honest hasMore even when exactly a page of records exists.
  const fetched=await exec(`SELECT id,body,source,direction,status,error,created_at FROM rp_messages
    WHERE user_id=$1 AND thread_id=$2
    AND ($3::timestamptz IS NULL OR (created_at,id)<($3::timestamptz,$4::uuid))
    ORDER BY created_at DESC,id DESC LIMIT $5`,[userId,threadId,before?.createdAt||null,before?.id||null,HISTORY_PAGE_SIZE+1]);
  const hasMore=fetched.length>HISTORY_PAGE_SIZE;
  const page=fetched.slice(0,HISTORY_PAGE_SIZE).reverse();
  return {messages:page,hasMore,nextCursor:hasMore?encodeHistoryCursor(page[0]):null};
}
