# Finish the immersive visual overhaul

The stadium backdrop, photographic header, glass cards, glossy buttons, and club crests are in place on Predict, Fixtures and History. This plan finishes the remaining flat surfaces and ships it.

## 1. Glass treatment for the last flat blocks

- `NextFixtureCountdown.tsx` — swap the two plain `bg-card` containers (countdown card + empty state) for the shared `glass-card` surface; add `TeamCrest` badges beside the home/away names.
- `FixtureTicker.tsx` — give the ticker bar the same glass look (translucent navy + backdrop blur) instead of `bg-card/95`, and add small `TeamCrest` badges (size-4) before each team name in the scrolling items.

## 2. League table crests

- `table.tsx` — no team crests apply (rows are player names), but keep as-is since it uses the shared `Card` which is already glass. Verify visually only.
- `FormGuide.tsx` — add small `TeamCrest` badges next to team names where fixture opponents are shown, if it renders team names.

## 3. Verify remaining pages

- Chat and Account inherit the glass `Card` and already show avatars — screenshot check only, no code changes expected.
- Confirm the banner header, backdrop blur, and button gloss read well on Predict, Table, History, Chat, Account, Fixtures.

## 4. Screenshot pass and publish

- Run the browser check against the live preview (sign in, visit each signed-in page, screenshot).
- Fix any contrast or layout issues found.
- Check the build log is clean, then publish the latest build.

## Technical notes

- Presentational changes only — no queries, mutations, RLS or scoring touched.
- All styling through existing tokens and the `glass-card` utility; no hardcoded colours.
- Files touched: `src/components/NextFixtureCountdown.tsx`, `src/components/FixtureTicker.tsx`, possibly `src/components/FormGuide.tsx`.
