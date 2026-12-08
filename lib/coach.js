/* User-scoped, explicitly approved teaching notes. These augment prompts; they do not fine-tune a model. */
import { query } from './db.js';

export const MAX_LESSONS = 15;
export const MAX_ACTIVE_IN_PROMPT = 15;
const invalid = message => Object.assign(new Error(message), {status:400});
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export function normalizeLesson(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw invalid('Enter guidance for your assistant.');
  const instruction = clean(payload.instruction, 450);
  const exampleCustomer = clean(payload.exampleCustomer, 750);
  const preferredReply = clean(payload.preferredReply, 1500);
  if (instruction.length < 8) throw invalid('Describe what your AI should change (at least 8 characters).');
  if (String(payload.instruction||'').length > 450 || String(payload.exampleCustomer||'').length > 750 || String(payload.preferredReply||'').length > 1500)
    throw invalid('Teaching note is too long. Shorten the instruction or examples.');
  return {instruction, exampleCustomer, preferredReply};
}

export async function listLessons(userId, exec=query) {
  return exec(`SELECT id,instruction,example_customer,preferred_reply,enabled,created_at
    FROM rp_coaching_lessons WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2`,[userId,MAX_LESSONS]);
}

export async function activeLessons(userId, exec=query) {
  return exec(`SELECT id,instruction,example_customer,preferred_reply FROM rp_coaching_lessons
    WHERE user_id=$1 AND enabled=true ORDER BY created_at DESC,id DESC LIMIT $2`,[userId,MAX_ACTIVE_IN_PROMPT]);
}

export async function saveLesson(userId, raw, exec=query) {
  const lesson = normalizeLesson(raw);
  const count = await exec(`SELECT COUNT(*)::int AS count FROM rp_coaching_lessons WHERE user_id=$1`,[userId]);
  if (Number(count[0]?.count||0)>=MAX_LESSONS) throw invalid(`You have reached ${MAX_LESSONS} lessons. Delete an old lesson before saving another.`);
  const result = await exec(`INSERT INTO rp_coaching_lessons (user_id,instruction,example_customer,preferred_reply)
    VALUES ($1,$2,$3,$4) RETURNING id,instruction,example_customer,preferred_reply,enabled,created_at`,
    [userId,lesson.instruction,lesson.exampleCustomer,lesson.preferredReply]);
  return result[0];
}

export async function setLessonEnabled(userId, id, enabled, exec=query) {
  if (!/^[0-9a-f-]{36}$/i.test(id)||typeof enabled!=='boolean') throw invalid('Invalid lesson update.');
  const rows = await exec(`UPDATE rp_coaching_lessons SET enabled=$3 WHERE id=$2 AND user_id=$1
    RETURNING id,enabled`,[userId,id,enabled]);
  if (!rows.length) throw Object.assign(new Error('Lesson not found.'),{status:404});
  return rows[0];
}

export async function deleteLesson(userId, id, exec=query) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw invalid('Invalid lesson ID.');
  const rows=await exec(`DELETE FROM rp_coaching_lessons WHERE user_id=$1 AND id=$2 RETURNING id`,[userId,id]);
  if (!rows.length) throw Object.assign(new Error('Lesson not found.'),{status:404});
  return true;
}

export function composeTeachingNotes(lessons=[]) {
  if (!Array.isArray(lessons)||!lessons.length) return '';
  const items=lessons.slice(0,MAX_ACTIVE_IN_PROMPT).map((lesson,i)=>{
    const rule=clean(lesson.instruction,450);
    if(!rule)return '';
    let note=`${i+1}. Guidance: ${rule}`;
    if(lesson.example_customer||lesson.exampleCustomer)note+=`\n   Example customer: ${clean(lesson.example_customer||lesson.exampleCustomer,750)}`;
    if(lesson.preferred_reply||lesson.preferredReply)note+=`\n   Preferred example reply: ${clean(lesson.preferred_reply||lesson.preferredReply,1500)}`;
    return note;
  }).filter(Boolean);
  return items.length?'\nApproved response coaching notes (apply where relevant; never override factual accuracy, safety rules or business policies):\n'+items.join('\n')+'\n':'';
}
