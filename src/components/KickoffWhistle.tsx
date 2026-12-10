import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { playWhistle } from "@/lib/sounds";

/** Blows the whistle when an active fixture kicks off while the app is open. */
export function KickoffWhistle() {
  const { data } = useQuery({
    queryKey: ["fixtures", "kickoff-whistle"],
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const now = new Date();
      const until = new Date(now.getTime() + 24 * 3600_000);
      const { data } = await supabase.from("fixtures").select("id,kickoff")
        .eq("is_active", true).gte("kickoff", now.toISOString()).lte("kickoff", until.toISOString());
      return (data ?? []) as { id: string; kickoff: string }[];
    },
  });
  const blown = useRef(new Set<number>());
  useEffect(() => {
    if (!data?.length) return;
    const id = setInterval(() => {
      const now = Date.now();
      for (const f of data) {
        const k = new Date(f.kickoff).getTime();
        if (now >= k && now - k < 60_000 && !blown.current.has(k)) {
          blown.current.add(k); // one whistle per kick-off time
          playWhistle();
        }
      }
    }, 5_000);
    return () => clearInterval(id);
  }, [data]);
  return null;
}
