import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ReminderResult } from "./match-reminders.server";

const SETTING_KEY = "whatsapp_reminders";

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: role } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!role) throw new Error("Admin access required");
}

export const getReminderSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase
      .from("app_settings")
      .select("value")
      .eq("key", SETTING_KEY)
      .maybeSingle();
    const value = (data?.value ?? {}) as { enabled?: boolean };
    return {
      enabled: value.enabled === true,
      webhookConfigured: !!process.env["MATCH_REMINDER_WEBHOOK_URL"],
    };
  });

export const setReminderSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ enabled: z.boolean() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("app_settings")
      .upsert({ key: SETTING_KEY, value: { enabled: data.enabled } }, { onConflict: "key" });
    if (error) throw new Error(error.message);
    return { enabled: data.enabled };
  });

export const sendMatchReminders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ gameWeek: z.number().int().nullable().optional() }).parse(data ?? {}),
  )
  .handler(async ({ data, context }): Promise<ReminderResult> => {
    await assertAdmin(context);

    const { data: setting } = await context.supabase
      .from("app_settings")
      .select("value")
      .eq("key", SETTING_KEY)
      .maybeSingle();
    const enabled = ((setting?.value ?? {}) as { enabled?: boolean }).enabled === true;
    if (!enabled) return { status: "skipped", reason: "Reminders are turned off", count: 0 };

    let query = context.supabase
      .from("fixtures")
      .select("home_team, away_team, kickoff, competition")
      .order("kickoff", { ascending: true });

    const gameWeek = data.gameWeek ?? null;
    query = gameWeek === null ? query.is("game_week", null) : query.eq("game_week", gameWeek);

    const { data: rows, error } = await query;
    if (error) return { status: "failed", reason: error.message, count: 0 };
    if (!rows?.length) return { status: "skipped", reason: "No fixtures for that game week", count: 0 };

    const { buildReminderPayload, postReminderPayload } = await import("./match-reminders.server");
    return postReminderPayload(buildReminderPayload(gameWeek, rows));
  });
