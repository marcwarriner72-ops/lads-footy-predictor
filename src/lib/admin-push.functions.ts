import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";

export const sendCustomPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ title: z.string().trim().min(1).max(80), body: z.string().trim().min(1).max(300) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: role } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("Admin access required");

    const lovableKey = process.env["LOVABLE_API_KEY"];
    const fcmKey = process.env["FIREBASE_MESSAGING_API_KEY"];
    if (!lovableKey || !fcmKey) throw new Error("Push notifications are not configured");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: tokens } = await supabaseAdmin.from("push_tokens").select("token");
    let sent = 0;
    let failed = 0;
    for (const { token } of tokens ?? []) {
      const res = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${lovableKey}`,
          "X-Connection-Api-Key": fcmKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: data.title, body: data.body },
            data: { path: "/predict" },
            webpush: { fcm_options: { link: "/predict" } },
          },
        }),
      });
      if (res.ok) sent++;
      else {
        failed++;
        const text = await res.text();
        console.error(`FCM send failed [${res.status}]: ${text}`);
        if (res.status === 404 || (res.status === 400 && text.includes("INVALID_ARGUMENT"))) {
          await supabaseAdmin.from("push_tokens").delete().eq("token", token);
        }
      }
    }
    return { sent, failed, devices: tokens?.length ?? 0 };
  });
