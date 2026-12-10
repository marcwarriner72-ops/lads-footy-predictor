# AI "Ask the Gaffer" assistant

Players can ask about their own picks, results, points and table position, and get personalised answers from an AI assistant.

## What players get
- New "Ask" page in the app menu (bottom bar on mobile, top nav on desktop).
- One ongoing conversation per player, saved to their account (works on any device), with a "New conversation" button to clear it.
- Suggested starter questions: "How many points did I get in GW7?", "Where am I in the table?", "Which picks earned me 5 points?", "How did my jokers do?".
- Answers stream in live, formatted nicely; a typing indicator shows while it thinks.
- The assistant only sees the asking player's own picks plus public info (fixtures, results, league table) — never other players' private picks for matches not yet kicked off.

## How it works
- Each question is answered by the default AI model through Lovable AI (no key needed from you; usage uses workspace AI credits).
- The assistant uses lookup tools to fetch real data rather than guessing: my predictions (by game week), fixtures and results, my points breakdown, league table / per-week standings.
- Clear error messages for rate limits or out-of-credits.

## Data safety
- New storage only for the assistant conversation. No changes to predictions, results, scoring or existing tables.

## Technical details
- Migration: `assistant_messages` table (id uuid, user_id, role, parts jsonb, ui_message_id text, created_at) with GRANTs + RLS scoped to `auth.uid()`.
- Server route `src/routes/api/assistant.ts` (POST): verifies bearer token, loads history, `streamText` via `@ai-sdk/openai` `.responses("openai/gpt-6-astra")` with required providerOptions (store:false, reasoning), tools querying Supabase as the user (RLS applies), `stopWhen: stepCountIs(50)`, `toUIMessageStreamResponse({ originalMessages, onFinish })` persisting messages with error checks.
- Page `src/routes/_authenticated/ask.tsx` using `useChat` + AI Elements (Conversation, Message, MessageResponse, PromptInput, Tool collapsed), glass styling to match the app, football-specific agent identity; head() metadata.
- Add "Ask" to AppShell nav. Ensure `LOVABLE_API_KEY` exists.
- Verify with a real signed-in request and a follow-up question.
