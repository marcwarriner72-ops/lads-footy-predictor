# Admin: edit fixtures even after kick-off

Right now the Admin page hides the fixture **Edit** button once a match's kick-off time has passed, so a game stuck in the wrong game week can't be corrected. The database rules already allow admins to change any fixture at any time — it's only the interface that blocks it.

## What changes

- The **Edit** button shows on every fixture, including finished ones.
- When editing a fixture that has already kicked off, the edit panel shows a short caution note ("This match has already started — changes affect points and standings") so it's clear the change is deliberate.
- Editable fields stay the same: home team, away team, kick-off date/time, game week, competition.
- After saving, the fixture list, league table, game-week table and history refresh so the corrected game week is reflected immediately.

## What stays exactly as-is

- Score entry / "Save result" on each fixture.
- The existing "Override predictions" section (per-player score overrides).
- Player removal, competition management, feedback review.
- Joker rules and all scoring logic.

## Technical notes

- `src/routes/_authenticated/admin.tsx`: remove the `!started` condition gating the Edit button; add the started-match caution inside the edit form; keep `saveDetails` as-is and broaden the post-save cache invalidation to the standings/history query keys.
- No database migration needed — the `fixtures_admin_all` policy already permits admin updates regardless of kick-off.
