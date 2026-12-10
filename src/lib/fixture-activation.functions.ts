import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { validateSelection } from "./fixture-selection";

export const activateFixtures = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ ids: z.array(z.string().uuid()), week: z.number().int().positive() }).parse(input))
  .handler(async ({ data, context }) => {
    const ids = validateSelection(data.ids);
    const { data: count, error } = await context.supabase.rpc("activate_game_week", { _fixture_ids: ids, _game_week: data.week });
    if (error) throw new Error(error.message);
    return { count, week: data.week };
  });