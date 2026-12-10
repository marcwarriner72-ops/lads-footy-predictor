# 1-hour kick-off push reminders (Firebase Cloud Messaging)

## What you'll get
- Players who press **Enable Reminders** get a phone/browser push alert about 1 hour before the first match of each game week kicks off:
  - Title: "🚨 Gameweek Lockdown!"
  - Body: "The next match week kicks off in 1 hour. Get your predictions locked in now!"
- Each game week only sends its alert once. If you add fixtures again later, nobody gets a second alert.
- Tapping the alert opens the Predict page.
- The **Enable Reminders** button goes on the Account page, in the existing "Deadline reminders" card. A small one-time banner on Predict also asks players to switch it on. Clear messages for: "open the app in its own tab" (alerts can't be switched on inside the Lovable preview), "blocked in browser settings", and "not supported on this device". On iPhone, players have to add the app to their Home Screen first.

## What I need from you
No keys pasted into chat. When building starts, a **Firebase Cloud Messaging connect card** appears. In it you:
1. Upload your Firebase **service account** file (Firebase console → Project settings → Service accounts → Generate new private key).
2. Tick **Include web push** and enter the **Web API key**, **App ID** (Project settings → General → your Web app) and the **VAPID public key** (Project settings → Cloud Messaging → Web Push certificates → Generate key pair).

If you don't have a Firebase project yet: create one for free at console.firebase.google.com and add a **Web app** to it.

## Cost note
Checking every 15 minutes means 96 checks a day. Each check is tiny, but it keeps your backend awake around the clock, which can raise Cloud usage a little. Alerts can arrive up to 15 minutes later than planned, which is why there's a 45–60 minute window. A check every 30 minutes would halve the checks, but alerts would sometimes come with only 30 minutes left. I'll go with 15 minutes as you asked unless you say otherwise.

## Technical details
- **Migration**
  - `fixtures.reminder_sent boolean not null default false`. There is no separate gameweeks table, so a week counts as reminded once all of its fixtures are flagged.
  - New table `public.push_tokens` with these columns: id, user_id uuid (no foreign key to auth.users), token text unique, created_at, last_seen_at.
  - GRANTs for authenticated and service_role, RLS limited to the user's own rows, plus service_role access.
- **Client**
  - `src/lib/push.ts` uses the `enablePush()` pattern from the connector guidance: iframe check, permission request, service worker register, `getToken`. Only the `firebase` package gets added.
  - `public/firebase-messaging-sw.js` reads its settings from the query string and handles `notificationclick` by opening /predict.
  - The token is saved through an authenticated server function `registerPushToken` that upserts into push_tokens.
- **Scheduled endpoint**: `src/routes/api/public/hooks/kickoff-reminders.ts` (POST).
  - It checks a server-only `CRON_SECRET` header, generated with generate_secret, so random callers can't trigger sends.
  - It loads the admin client inside the handler and works out the earliest kickoff per game_week among fixtures where reminder_sent = false. A week is selected when that kickoff is between now+45m and now+60m.
  - For each selected week it sends one FCM v1 message per token through the connector gateway (`v1/projects/_/messages:send`), with the title and body exactly as given and `data.path=/predict`.
  - Stale tokens (404 UNREGISTERED or 400 INVALID_ARGUMENT) are deleted.
  - After the sends, it sets reminder_sent = true for all of that week's fixtures. The update has a `where reminder_sent = false` guard, so two overlapping runs can't double-send.
  - Fixtures whose kickoff has already passed are also marked sent, so old weeks never fire.
- **Cron**: enable pg_cron + pg_net. `cron.schedule('kickoff-reminders', '*/15 * * * *', net.http_post(...))` calls the stable published URL with the secret header, using an empty body. It's set up through run_sql, not a migration.
- **Tests**: a small vitest for the week-selection rule. A kickoff at +50m is selected; +30m, +70m and already-flagged weeks are not.
- **Note**: the alert only reaches players who have pressed Enable Reminders on that device. The existing in-app deadline banner stays as it is.
