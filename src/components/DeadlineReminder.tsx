import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { AlarmClock } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/useSession";

const WINDOW_MS = 24 * 60 * 60 * 1000;

function useDeadline() {
  const { data: user } = useCurrentUser();

  return useQuery({
    queryKey: ["fixtures", "deadline-reminder", user?.id],
    enabled: !!user?.id,
    refetchInterval: 60_000,
    queryFn: async () => {
      const now = new Date();
      const until = new Date(now.getTime() + WINDOW_MS);

      const [{ data: profile }, { data: fixtures }, { data: preds }] = await Promise.all([
        supabase.from("profiles").select("reminders_enabled").eq("id", user!.id).maybeSingle(),
        supabase
          .from("fixtures")
          .select("id, kickoff, home_team, away_team")
          .eq("is_active", true)
          .gt("kickoff", now.toISOString())
          .lt("kickoff", until.toISOString())
          .order("kickoff", { ascending: true }),
        supabase.from("predictions").select("fixture_id").eq("user_id", user!.id),
      ]);

      if (profile?.reminders_enabled === false) return null;
      const predicted = new Set((preds ?? []).map((p) => p.fixture_id));
      const missing = (fixtures ?? []).filter((f) => !predicted.has(f.id));
      if (!missing.length) return null;
      return { count: missing.length, next: missing[0]! };
    },
  });
}

export function DeadlineReminder() {
  const { data } = useDeadline();
  const notified = useRef<string | null>(null);

  useEffect(() => {
    if (!data || typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    const key = `${data.next.id}-${data.count}`;
    if (notified.current === key) return;
    notified.current = key;
    new Notification("Guinness Drinkers Footy Predictor — deadline coming up", {
      body: `${data.count} fixture${data.count > 1 ? "s" : ""} kick off within 24 hours and you haven't predicted yet.`,
    });
  }, [data]);

  if (!data) return null;

  const mins = Math.max(0, Math.round((new Date(data.next.kickoff).getTime() - Date.now()) / 60000));
  const hrs = Math.floor(mins / 60);

  return (
    <Link
      to="/predict"
      className="flex items-center justify-center gap-2 bg-destructive/90 px-4 py-2 text-center text-xs font-semibold text-destructive-foreground transition-opacity hover:opacity-90"
    >
      <AlarmClock className="size-4" />
      {data.count} prediction{data.count > 1 ? "s" : ""} still missing — next deadline{" "}
      {hrs > 0 ? `in ${hrs}h ${mins % 60}m` : `in ${mins}m`} ({data.next.home_team} v{" "}
      {data.next.away_team})
    </Link>
  );
}
