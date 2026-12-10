# Joker badge, locked top bar, colour themes, live streams

## 1. Joker shown next to results
- On Predict (settled + locked cards), History, and the game-week Table breakdown, show a small gold "Joker x2" badge right beside the result/points when that pick was the joker.
- Same badge in admin's results list so you can see who played it.

## 2. Lock the top while scrolling
- The header (logo, Cheltenham bar, and the Fixtures / Admin tabs underneath) stays fixed at the top; only the page content below scrolls.
- Works on phone and desktop; the Start button + ticker at the bottom stay as they are.

## 3. More colour choices
- Add a "Theme colour" picker next to the light/dark switch with 5 options: Blue (current), Claret & Gold, Green & White, Red & Black, Purple & Teal.
- Each works in light and dark mode, keeps text easy to read, and is remembered per device.

## 4. Live fixture streams
- Honest limit: free legal live streams of Premier League/Championship matches don't exist — broadcasters (Sky, TNT, Amazon) block embedding, which is why "video unavailable" appears. Unofficial pirate streams can't be embedded safely or legally.
- What we can do instead:
  - Replace the broken video with a working embed of free official highlights (e.g. Sky Sports / BBC YouTube channels) and, per fixture, a live match tracker (score, events, stats) from a free widget.
  - Keep a "Watch on Sky / TNT / Amazon" button opening the official broadcaster in a new tab.

## Technical details
- Joker: predictions already have a joker flag; add a shared `JokerBadge` component and use it in predict.tsx, history.tsx, table.tsx week view, admin.tsx.
- Header: already `sticky top-0`; move the sub-tabs inside it and remove `overflow-hidden`/ancestor overflow that breaks sticky.
- Colours: `[data-palette=...]` overrides of --primary/--accent/--ring in styles.css; `usePalette` hook (localStorage) applied pre-paint in __root.tsx.
- Streams: fixtures.tsx iframe swapped for a highlights playlist embed + free match-tracker widget; no data changes.
