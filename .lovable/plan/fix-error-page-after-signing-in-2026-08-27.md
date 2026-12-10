# Fix: error page after signing in

## What we know

- Sign-in itself is succeeding: the auth service logs show a successful login and a stream of successful account lookups right after it.
- The published site's home page and sign-in page both load fine (checked directly).
- The last build completed with no errors.
- The error text you're seeing ("something went wrong on our end") is used by two different fallbacks in the app: the in-app error screen, and the server's 500 fallback page. Which one is showing tells us where the failure is, and I can't tell them apart yet.

So the cause is not confirmed. The plan starts by pinning it down rather than guessing at a fix.

## Step 1 — Reproduce and capture the real error

- Sign in against the published site in an automated browser using a throwaway test account, capturing the browser console, the failing network request, and a screenshot at the moment the error appears.
- If it only happens for an existing account (not a fresh one), repeat on the preview build to compare, and check the server logs for that exact moment.

This gives the actual error message and the request that failed, instead of the generic fallback wording.

## Step 2 — Make the failure legible (small, permanent improvement)

Regardless of the root cause, the post-login screen currently collapses any data-loading failure into the generic error page. I'll:

- Surface the underlying error message on the in-app error screen (short, non-technical summary plus a "Try again" that reloads data properly).
- Report the error to Lovable error capture so future occurrences show up in logs with a stack trace.

## Step 3 — Fix the root cause

Once Step 1 names it, apply the targeted fix. The most likely candidates given the recent changes are, in rough order:

1. A data read the signed-in screen makes (predictions, league table view, profile photo link) failing under the database access rules and throwing during render.
2. The profile-photo signed-link lookup failing for accounts without a photo.
3. A stale published build serving code that no longer matches the database.

I'll confirm which before changing anything, then re-verify by signing in end to end again.

## Notes

- No database schema changes are planned unless Step 1 shows an access-rule problem.
- If it turns out to be a stale deployment, the fix is simply republishing.

## One thing that would speed this up

If you can send the screenshot you took, I can tell immediately which of the two error screens it is, which skips most of Step 1.
