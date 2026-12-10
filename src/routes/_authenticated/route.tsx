import { createFileRoute, Outlet, isRedirect, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) throw redirect({ to: "/auth" });
      return { user: data.user };
    } catch (err) {
      if (isRedirect(err)) throw err;
      // A stale or revoked session can make the session lookup throw outright.
      // Clear it locally and send the player to sign in instead of crashing.
      console.error(err);
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // ignore — we're already recovering
      }
      throw redirect({ to: "/auth" });
    }
  },
  component: () => <Outlet />,
});
