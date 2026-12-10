import { createFileRoute } from "@tanstack/react-router";
import { REMINDER_BODY, REMINDER_TITLE, selectDueWeeks } from "@/lib/kickoff-reminders";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";

export const Route = createFileRoute("/api/public/hooks/kickoff-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("x-cron-token") ?? "";
        if (!token) return new Response("Unauthorized", { status: 401 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: ok } = await supabaseAdmin.rpc("check_cron_token", { _token: token });
        if (!ok) return new Response("Unauthorized", { status: 401 });

        // Auto-Pick Safety Net: fill default scores for kicked-off matches with no pick.
        await supabaseAdmin.rpc("apply_auto_picks");

        const lovableKey = process.env["LOVABLE_API_KEY"];
        const fcmKey = process.env["FIREBASE_MESSAGING_API_KEY"];
        if (!lovableKey || !fcmKey) return Response.json({ error: "Push not configured" }, { status: 500 });

        const now = new Date();
        // Old weeks never fire.
        await supabaseAdmin
          .from("fixtures")
          .update({ reminder_sent: true })
          .eq("reminder_sent", false)
          .lt("kickoff", now.toISOString());

        const { data: rows, error } = await supabaseAdmin
          .from("fixtures")
          .select("game_week, kickoff, reminder_sent")
          .eq("reminder_sent", false);
        if (error) return Response.json({ error: error.message }, { status: 500 });

        const weeks = selectDueWeeks(rows ?? [], now);
        const results: Array<{ gameWeek: number; sent: number }> = [];

        for (const week of weeks) {
          // Claim the week first so overlapping runs can't double-send.
          const { data: claimed } = await supabaseAdmin
            .from("fixtures")
            .update({ reminder_sent: true })
            .eq("game_week", week)
            .eq("reminder_sent", false)
            .select("id");
          if (!claimed?.length) continue;

          const { data: tokens } = await supabaseAdmin.from("push_tokens").select("token");
          let sent = 0;
          for (const { token: deviceToken } of tokens ?? []) {
            const res = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${lovableKey}`,
                "X-Connection-Api-Key": fcmKey,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                message: {
                  token: deviceToken,
                  notification: { title: REMINDER_TITLE, body: REMINDER_BODY },
                  data: { path: "/predict" },
                  webpush: { fcm_options: { link: "/predict" } },
                },
              }),
            });
            if (res.ok) sent++;
            else {
              const body = await res.text();
              console.error(`FCM send failed [${res.status}]: ${body}`);
              if (res.status === 404 || (res.status === 400 && body.includes("INVALID_ARGUMENT"))) {
                await supabaseAdmin.from("push_tokens").delete().eq("token", deviceToken);
              }
            }
          }
          results.push({ gameWeek: week, sent });
        }

        return Response.json({ ok: true, results });
      },
    },
  },
});
