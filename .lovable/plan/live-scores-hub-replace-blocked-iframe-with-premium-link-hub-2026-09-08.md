# Live Scores Hub — replace blocked iframe with premium link hub

FlashScore's security headers prevent iframe embedding, so the Live Scores page will stop trying to render an iframe and instead become a permanent, polished launch hub.

## 1. Remove iframe and fallback state

- Delete the `blocked` state, `loaded` ref, `useEffect` timeout, and the `<iframe>` element from `src/routes/scores.tsx`.
- Remove the conditional blocked/fallback rendering branches.

## 2. Build the premium hub layout

- Keep the sticky header and "Back" link.
- Keep the "Live Scores" heading in the existing stadium-green `text-accent-pitch` style.
- Add a professional subheading below the heading:
  "Select a competition below to launch live, second-by-second audio, match commentary, and official stats trackers in a secure matchday window."
- Render the hub inside the existing `glass-card rounded-2xl` container.

## 3. Dynamic matchday link cards

- Replace the plain league buttons with highly polished visual cards for:
  - Premier League
  - Championship
  - League One
  - League Two
- Each card uses the existing glass/gloss surfaces and tokens (`glass-card`, `gloss-surface`, hover states).
- Show the competition name and a small `ExternalLink` icon from `lucide-react`.
- Keep the "Open FlashScore" primary action as a large, glossy stadium-green button at the top of the hub, also with an `ExternalLink` icon.

## 4. Safe external navigation

- Every external link (`Open FlashScore` and all four league cards) uses `target="_blank"` and `rel="noopener noreferrer"`.
- No iframe or embedded window is attempted.

## 5. Visual polish

- Use the existing heading, typography, spacing, and colour tokens.
- Cards sit in a responsive grid (1 column on mobile, 2 on tablet+).
- Add subtle hover lift/brightness transitions consistent with the app's glossy buttons.

## Technical notes

- File touched: `src/routes/scores.tsx` only.
- No database, auth, RLS, or scoring changes.
- All styling through existing Tailwind tokens and glass/gloss utilities; no hardcoded colours.
