# Immersive visual overhaul

Replace the flat blocks with a stadium-lit, glassmorphic look across the signed-in app, without changing any game logic, scoring, or data.

## 1. Cinematic background

- Add a generated high-resolution stadium image (dark pitch under floodlights, crowd blurred) as a fixed, full-page background layer behind everything.
- Over it: a dark navy scrim plus a soft blur so all text keeps full contrast. Implemented as a background layer in the root layout with tokens in `src/styles.css`, so every page inherits it.
- Reduced-motion and mobile safe: the layer is fixed and non-interactive, no parallax.

## 2. Photographic banner header

- The top area (Cheltenham strip + logo header) sits on a slim action-football banner image with a gradient fade into the page, instead of the current solid bar.
- Logo and nav stay exactly where they are; only the backdrop changes.

## 3. Club badges

- Every team name on prediction, history, table and fixture rows gets a circular crest to its left.
- A shared `TeamCrest` component renders a circular badge with the club's initials over a colour derived from the club name (stable per team), with a glossy ring. On the Live Fixtures page, where the feed already supplies real crest URLs, the real crest is used and the initials badge is the fallback.
- Layout per row: crest, name, then score inputs — consistent everywhere.

## 4. Glass cards and tactile controls

- New reusable glass surface: translucent navy, blurred backdrop, thin neon-blue border, inner highlight, soft outer shadow. Applied to match cards, table cards, history cards, account panels and the fixtures list.
- Prediction score inputs and the Save / Joker buttons get gloss gradients, inner shadow and a pressed state so they feel like physical controls.

## Technical notes

- Two generated images saved to `src/assets` (stadium background, banner) and imported directly; no external Unsplash hotlinking, which keeps load fast and avoids broken remote images.
- New tokens in `src/styles.css`: `--glass-bg`, `--glass-border`, `--glass-inner`, `--gradient-gloss`, plus `@utility glass-card` and `@utility gloss-button`. No hardcoded colour classes in components.
- Files touched: `src/styles.css`, `src/routes/__root.tsx`, `src/components/AppShell.tsx`, new `src/components/TeamCrest.tsx`, and the presentational parts of `predict.tsx`, `table.tsx`, `history.tsx`, `account.tsx`, `chat.tsx`, `fixtures.tsx`.
- Queries, mutations, RLS and scoring untouched.
