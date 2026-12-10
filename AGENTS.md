<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- AI assistant: /api/assistant server route streams a Groq model (first available of GROQ_MODELS, via the OpenAI-compatible chat API) with RLS-scoped user client tools; history in assistant_messages. Why: personal answers only from the player's own data.
- Kick-off push reminders: pg_cron (every 15 min) calls /api/public/hooks/kickoff-reminders with a token from private.cron_config, checked via service-role-only check_cron_token; FCM sends via the connector gateway; fixtures.reminder_sent claims a week before sending. Why: no browser-readable token can trigger sends, and overlapping runs can't double-send.
- Fixture candidates remain inactive until the authenticated admin calls activate_game_week through fixture-activation.functions.ts; this transaction validates distinct IDs and atomically replaces only that week's old active set and finished weeks, keeping other upcoming weeks open. Why: failed saves must not expose all candidates or clear the previous selection.
- Weekend imports use authenticated server-side fixture feeds with per-league coverage reporting and CSV fallback for unsupported divisions. Why: missing regional coverage must never be disguised with invented matches.
- Push opt-in checks iframe and iOS Home Screen restrictions before loading Firebase and requests permission within the original tap gesture. Why: unsupported embedded browsers need actionable guidance, not a generic registration failure.
- Kick-off fallback stays in the service-role-only apply_auto_picks function called by the existing reminder schedule; use conflict-safe inserts and a rollout cutoff for new eligibility. Why: duplicate runs must not replace saved picks or alter historical weeks.
- Test scheduled prediction SQL with PGlite and the applied migration itself. Why: isolated PostgreSQL checks exercise the real function without modifying players' fixtures or predictions.
- Render the shared BrandName wordmark in app headers and loading screens; retain legacy browser-storage keys during rebrands. Why: branding stays consistent without resetting player preferences.
- One-off joker resets use own-readable, privileged-write gameweek deadline rows enforced by the prediction trigger and automatic runner; score locks remain unchanged. Why: grace periods cannot be extended by players or undone by scheduled auto-jokers.
