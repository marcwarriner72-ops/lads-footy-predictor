# WhatsApp Group Reminders (match-reminders)

Send a gameweek's match list to an external webhook so it can be posted to a WhatsApp group.

## What you'll get

- A new **Settings** panel on the Admin page with a toggle: **Enable WhatsApp Group Reminders**.
- Under the toggle, a **Send now** button plus a game-week selector, so you can push a match list at any time.
- Automatic sending whenever fixtures are added or edited, once the toggle is on.
- Until a webhook address is saved, sending is skipped and the admin panel shows "No webhook address saved yet" — nothing errors.
- A short status line showing the result of the last send (sent, skipped, or failed).

## Payload

For each send, one JSON body:

```text
{
  "event": "gameweek.fixtures",
  "gameWeek": 5,
  "sentAt": "2026-09-09T20:00:00Z",
  "matches": [
    { "homeTeam": "Arsenal", "awayTeam": "Chelsea", "kickoff": "2026-09-12T14:00:00Z",
      "competition": "Premier League" }
  ]
}
```

## Technical details

- **Settings storage**: new `public.app_settings` table (key text primary key, value jsonb, timestamps). Readable by authenticated users; only admins (via `private.has_role`) may write. Standard GRANTs + RLS. Seeded row `whatsapp_reminders` = `{"enabled": false}`.
- **Secret**: webhook address stored as a secret `MATCH_REMINDER_WEBHOOK_URL`, requested from you after this is built. Never exposed to the browser.
- **Server functions** in `src/lib/match-reminders.functions.ts` (no edge function — this stack uses server functions):
  - `getReminderSettings` / `setReminderSettings` — admin-guarded read/write of the toggle.
  - `sendMatchReminders({ gameWeek })` — admin-guarded; verifies the caller's admin role, reads the toggle, loads that week's fixtures ordered by kickoff, builds the payload above, POSTs it with `Content-Type: application/json`. Returns `{ status: 'sent' | 'skipped' | 'failed', reason?, count }`; never throws on a webhook failure.
  - Shared build/post helper in `src/lib/match-reminders.server.ts`.
- **Automatic trigger**: after a successful fixture create/update/delete in the existing admin fixture mutations, call `sendMatchReminders` for the affected game week, fire-and-forget so admin saves never block or fail on the webhook.
- **UI**: `AdminSettingsSection` in `src/routes/_authenticated/admin.tsx` using the existing shadcn `Switch`, glass card styling, and TanStack Query for read/mutate.
- No change to scoring, predictions, or the league table.
