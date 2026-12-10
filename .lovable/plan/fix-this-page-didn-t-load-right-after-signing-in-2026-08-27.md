# Fix: "This page didn't load" right after signing in

## What the screenshot tells us

The screen you photographed is the app's own in-app error boundary ("This page didn't load" with Try again / Go home), not the server's crash page. That narrows it a lot:

- The sign-in itself works — the auth logs show a successful login at the time you tried.
- The server served every page request with a normal 200; there is no server-side crash in the logs.
- So the failure is in the browser: something on the signed-in Predictions screen throws while rendering, and the whole page is replaced by the fallback.

The exact throwing line is still unconfirmed, so step 1 pins it down before anything is changed.

## Step 1 — Reproduce and capture the real error

- Sign in against the live site in an automated browser using a throwaway test account (this creates one extra player account, which can be removed afterwards from the Admin screen).
- Capture the browser console error and stack at the moment the fallback appears.
- Repeat the same flow against the current in-editor build to see whether the live site is simply running older code than the editor.

## Step 2 — Make failures visible instead of silent

The error screen currently hides the reason. I'll:

- Show a short summary of the underlying error on that screen, plus a proper "Try again" that re-runs the data fetch.
- Send the error to Lovable error capture so any repeat shows up with a stack trace in the logs.
- Add small local fallbacks around the always-on furniture (fixture ticker, deadline reminder, countdown, profile photo) so a failure in one strip can no longer blank the entire page.

## Step 3 — Fix the root cause

Once step 1 names it, apply the targeted fix and re-verify by signing in end to end. Current suspects, in order:

1. A render-time crash on the Predictions screen from data shaped unexpectedly — most likely a fixture with a missing game week or a prediction pointing at a fixture that was moved between game weeks during the recent admin edits.
2. The profile-photo signed-link lookup failing for an account without a photo.
3. The live site running an older build than the editor, so a fix already exists and just needs republishing.

## Then republish

After the fix is verified in the editor, republish so the live link your friends use is fixed too.

## Technical notes

- No database schema changes planned; if step 1 shows an access-rule problem, I'll flag it before touching policies.
- The temporary test account is deleted at the end.
