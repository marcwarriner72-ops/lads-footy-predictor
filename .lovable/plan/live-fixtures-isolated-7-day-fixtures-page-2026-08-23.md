# Live Fixtures — isolated 7-day fixtures page

A brand new, self-contained page at `/fixtures` showing every football fixture in the next 7 days, pulled from football-data.org with TheSportsDB as a secondary/fallback source. Nothing on the existing Predict, Table, History, Chat, Account, Admin or home pages changes, apart from one new nav link.

## What you get

- A new **Live Fixtures** page at `/fixtures`, reachable from the header nav and the mobile bottom bar (same styling as the other links).
- Fixtures for the next 7 days grouped by day, each row showing competition, kick-off time (UK time), home v away, crest/badge where available, and live/finished score when the match is under way or done.
- Filter chips to narrow by competition, plus a manual refresh; data auto-refreshes every 60 seconds.
- Clear empty state ("No fixtures in the next 7 days") and a friendly error state if a source is unavailable.
- Fixtures shown here are read-only reference info — they do not feed the prediction game or the database.

## Data sources

- Primary: football-data.org `/v4/matches?dateFrom=…&dateTo=…` for the competitions your plan covers (Premier League, Championship, League One, League Two, FA Cup, plus the other tiers the token exposes).
- Secondary: TheSportsDB public `eventsday.php` endpoints for the same date range, used to fill in leagues football-data.org doesn't return (non-league tiers, FA Vase/Trophy where available).
- Results from both sources are merged and de-duplicated on home team + away team + kick-off date, with football-data.org taking precedence.

## Technical notes

- Isolation: one new route file `src/routes/fixtures.tsx` (top-level, outside `_authenticated`, so it does not touch the protected layout) and one new fetch module `src/lib/fixtures.functions.ts`. No existing route file is edited except `src/components/AppShell.tsx`, where a single nav entry is appended to the existing `navItems` array.
- The football-data.org token is called from a `createServerFn` handler, never from the browser, so it isn't exposed in the client bundle and the CORS restriction on their API is avoided. The token `f15f7a252ba94e82b86c66244ecf4865` is stored as a backend secret (`FOOTBALL_DATA_TOKEN`) rather than hardcoded — I'll prompt you to save it when building.
- Data is read via TanStack Query (`useQuery`, 60s refetch), matching the pattern used elsewhere in the app; the route registers automatically through the generated route tree, leaving all other paths untouched.
- Rate limiting: football-data.org free tier allows 10 requests/minute, so the server function caches the merged response in memory for 60 seconds and shares it across visitors.
