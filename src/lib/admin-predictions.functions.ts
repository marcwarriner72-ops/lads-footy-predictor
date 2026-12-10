import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: role } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!role) throw new Error("Admin access required");
}

export const listFixturePredictions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ fixtureId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [{ data: players, error: pErr }, { data: preds, error: prErr }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, display_name").order("display_name"),
      supabaseAdmin
        .from("predictions")
        .select("user_id, home_score, away_score")
        .eq("fixture_id", data.fixtureId),
    ]);
    if (pErr) throw new Error(pErr.message);
    if (prErr) throw new Error(prErr.message);

    const byUser = new Map((preds ?? []).map((p) => [p.user_id, p]));
    return (players ?? []).map((p) => ({
      userId: p.id,
      displayName: p.display_name,
      homeScore: byUser.get(p.id)?.home_score ?? null,
      awayScore: byUser.get(p.id)?.away_score ?? null,
    }));
  });

export const overridePrediction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        fixtureId: z.string().uuid(),
        userId: z.string().uuid(),
        homeScore: z.number().int().min(0).max(99),
        awayScore: z.number().int().min(0).max(99),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing, error: selErr } = await supabaseAdmin
      .from("predictions")
      .select("id")
      .eq("fixture_id", data.fixtureId)
      .eq("user_id", data.userId)
      .maybeSingle();
    if (selErr) throw new Error(selErr.message);

    if (existing) {
      const { error } = await supabaseAdmin
        .from("predictions")
        .update({ home_score: data.homeScore, away_score: data.awayScore })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("predictions").insert({
        fixture_id: data.fixtureId,
        user_id: data.userId,
        home_score: data.homeScore,
        away_score: data.awayScore,
      });
      if (error) throw new Error(error.message);
    }

    return { ok: true };
  });
