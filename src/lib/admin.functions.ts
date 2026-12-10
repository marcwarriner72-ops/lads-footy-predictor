import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const deletePlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ userId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: role } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();

    if (!role) throw new Error("Admin access required");
    if (data.userId === context.userId) throw new Error("You cannot remove yourself");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);

    return { ok: true };
  });

async function requireAdmin(context: { supabase: any; userId: string }) {
  const { data: role } = await context.supabase
    .from("user_roles").select("role").eq("user_id", context.userId).eq("role", "admin").maybeSingle();
  if (!role) throw new Error("Admin access required");
}

/** Counts stored fixtures and the predictions attached to them (admin only). */
export const getFixtureClearStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const f = await supabaseAdmin.from("fixtures").select("id", { count: "exact", head: true });
    const p = await supabaseAdmin.from("predictions").select("id", { count: "exact", head: true });
    if (f.error || p.error) throw new Error("Could not count fixtures");
    return { fixtures: f.count ?? 0, predictions: p.count ?? 0 };
  });

/** Deletes every fixture, but only when no predictions exist (admin only). */
export const clearAllFixtures = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const p = await supabaseAdmin.from("predictions").select("id", { count: "exact", head: true });
    if (p.error) throw new Error("Could not check predictions");
    if ((p.count ?? 0) > 0) return { ok: false as const, predictions: p.count ?? 0, deleted: 0 };
    const { error, count } = await supabaseAdmin
      .from("fixtures").delete({ count: "exact" }).not("id", "is", null);
    if (error) throw new Error(error.message);
    return { ok: true as const, predictions: 0, deleted: count ?? 0 };
  });
