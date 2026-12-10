Add a separate FlashScore live-scores page, reachable from a new pill in the top bar.

## What you'll get

- A new "Live Scores" page at `/scores`, sitting alongside Live Fixtures.
- A pill button in the top bar (next to Live Fixtures and Admin) that opens it. The pill's active state uses a bright stadium-green accent.
- The page holds the FlashScore embed inside a dark frosted-glass card with rounded corners, matching the rest of the app.
- FlashScore blocks most sites from displaying it inside a frame. The page attempts the embed and, if it doesn't load, shows a styled panel inside the same glass card with a large button that opens FlashScore in a new tab, plus quick links to the England Premier League, Championship, League One and League Two score pages.

## Technical notes

- New route `src/routes/scores.tsx` (`ssr: false`), with its own `head()` title, description, og:title, og:description, og:type and twitter:card.
- Embed rendered as a 16:9 responsive `iframe` pointing at FlashScore's mobile scores view, wrapped in `glass-card rounded-xl`, with `sandbox`/`referrerPolicy` set and a load-timeout fallback (no `onload` fired within ~3s, or load error) that swaps in the link panel.
- New accent token `--accent-pitch` (stadium green) added to `:root` in `src/styles.css` and mapped in `@theme inline` as `--color-accent-pitch`; used only for the active nav pill state.
- `src/components/AppShell.tsx`: add a third pill `<Link to="/scores">` in the existing top pill row, using `activeProps` with the green accent classes. Existing Live Fixtures and Admin pills keep their current styling.
- No database, auth or scoring changes.
