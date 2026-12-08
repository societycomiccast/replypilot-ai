# AI coaching and full conversation history — ReplyPilot Cloud v1.3

This upgrade adds **interactive prompt coaching** and **paginated chat history**. It does **not** fine-tune, retrain, or alter Cloudflare-hosted model weights. It saves explicit, user-approved instructions and optional examples to the account database, then includes enabled notes in the assistant prompt for new AI replies.

## Teach the assistant while testing

1. Open **AI & Knowledge → Teach your assistant**.
2. Enter a customer message in **AI Playground** and press **Generate reply**.
3. Review the AI's answer. Enter **What should AI do differently?** and, optionally, your preferred reply wording.
4. Press **Preview better reply**. This tests the draft instruction with Cloudflare but does not affect live replies.
5. Press **Save lesson** to activate the guidance. Subsequent Playground tests and new eligible live AI replies use the instruction.
6. Manage **Pause / Enable / Delete** in the saved lessons list. There is a 15-lesson limit per user.

Before saving a lesson, update and save the business profile and factual knowledge if the answer was incorrect because facts were missing. Coaching cannot guarantee the same wording every time; Cloudflare model outputs are probabilistic. Review live replies using pilot-mode test accounts.

The admin can globally disable `ai_coaching` without removing existing lessons. Notes are only accessible within the owning user account and must not contain passwords, secrets, or other people's personal information.

## Scrolling long conversations

The conversation message panel now has its **own scrollbar**, independent of the dashboard. Open any conversation, scroll up to see older messages, or click **Load older messages**. The backend loads messages in pages of **60**, ordered by timestamp and ID. **Latest messages** jumps to the bottom. The viewport and loaded messages are preserved during refreshes. This avoids the old limitation where only a short slice of a growing chat was visible.

Messages stay in Neon; scrolling requests older pages without downloading the entire conversation at once. Cloud history is scoped by account, protecting users from cross-account message access.

## Troubleshooting

- If preview fails, check Cloudflare credentials, model access, and the Workers AI allowance. A displayed **Configured** badge does not prove live inference.
- If a lesson isn't applied, confirm **Save lesson**, confirm it is **Active**, and check the administrator's `ai_coaching` and `ai_playground` feature flags.
- Saved lessons apply to **new** AI responses; they do not edit existing messages.
- Conversation scrolling does not overcome an offline personal-account companion or unsuccessful provider delivery.
