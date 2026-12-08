# Release v1.3 — Coach the assistant and read full conversations

### Implemented

- Playground-based **Teach your assistant** workflow: test an incoming question, view the answer, enter guidance or preferred reply, preview a new answer before saving, save up to 15 active/paused teaching notes, and pause/enable/delete notes later.
- Enabled coaching notes are included in the Cloudflare prompt for both Playground tests and **new live AI replies**. Notes are isolated by tenant account and do not modify the base model weights.
- **Chat history pagination**: messages are fetched 60 at a time via account-scoped seek cursors; scroll up to load older, click Load older, and jump to Latest. A refresh does not drop already-loaded history.
- Existing admin portal and feature flags retained; new `ai_coaching` flag added. No new deployment secrets required.

### QA

- 53 Node.js automated tests passed, including authorization, prompting, coaching CRUD, cursor validation and older messaging logic.
- Mock-data headless Chromium UI smoke passed: coaching preview/save and 150-message pagination without console errors.
- `npm run check` passed.

### Known limitations

- No live Vercel/Neon/Cloudflare deployment or personal WhatsApp/Instagram delivery tested in this environment.
- Cloudflare outputs vary; lessons are prompt instructions, not fine-tuning.
- Personal WhatsApp/Instagram accounts still require an online companion, and unofficial integrations can be disconnected/restricted.

See `docs/UPGRADE-v1.3.md` and `docs/AI-COACHING-AND-HISTORY.md`.
