# Fix the Ask tab (keep it on free Groq)

## What's wrong
Ask the Gaffer already runs on your free Groq account, not the built-in AI. It broke because Groq has retired the model it was set to use ("llama-3.1-8b-instant"). Your Groq key still works fine. Groq now offers these chat models on your account: openai/gpt-oss-120b, openai/gpt-oss-20b, qwen/qwen3.8-27b.

## What I'll change
1. Switch Ask the Gaffer to **openai/gpt-oss-120b** (free on Groq, strong with looking up your picks and points).
2. Add an automatic backup: if that model fails or gets retired, it tries **openai/gpt-oss-20b**, then **qwen/qwen3.8-27b**. So a Groq model change won't break the tab again.
3. Show a clear message if Groq's free limit is hit ("Too busy, try again in a minute") instead of a generic error.
4. Test it signed in as you with a real question ("Where am I in the table?") and a follow-up.

No workspace AI credits used. No changes to picks, results or tables.

## Technical details
- `src/routes/api/assistant.ts`: replace `GROQ_MODEL` with an ordered `GROQ_MODELS` list; on `model_not_found`/4xx from the first model before streaming, retry with the next (probe via the first streamed chunk or a cheap pre-check cached per worker). Keep the existing `reasoning_content` stripping fetch wrapper (needed for gpt-oss), tools, persistence and onError.
- Verify via Playwright with a minted session.
