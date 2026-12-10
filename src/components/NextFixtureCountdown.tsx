import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { TeamCrest } from "@/components/TeamCrest";

type Fixture = {
  id: string;
  home_team: string;
  away_team: string;
  kickoff: string;
  competition: string | null;
  game_week: number | null;
};

function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    mins: Math.floor((total % 3600) / 60),
    secs: total % 60,
  };
}

export function NextFixtureCountdown() {
  const { data: fixture } = useQuery({
    queryKey: ["fixtures", "next-fixture"],
    refetchInterval: 60_000,
    queryFn: async (): Promise<Fixture | null> => {
      const { data } = await supabase
        .from("fixtures")
        .select("id, home_team, away_team, kickoff, competition, game_week")
        .eq("is_active", true)
        .gt("kickoff", new Date().toISOString())
        .order("kickoff", { ascending: true })
        .limit(1);
      return data?.[0] ?? null;
    },
  });

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!fixture) {
    return (
      <div className="glass-card rounded-xl p-6">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-accent">Next kick-off</p>
        <p className="mt-3 text-muted-foreground">No fixtures scheduled yet.</p>
      </div>
    );
  }

  const kickoff = new Date(fixture.kickoff);
  const { days, hours, mins, secs } = parts(kickoff.getTime() - now);
  const blocks = [
    { v: days, l: "Days" },
    { v: hours, l: "Hrs" },
    { v: mins, l: "Min" },
    { v: secs, l: "Sec" },
  ];

  return (
    <div className="glass-card rounded-xl p-6">
      <p className="text-sm font-semibold uppercase tracking-[0.3em] text-accent">Next kick-off</p>
      <h2 className="mt-3 flex flex-wrap items-center gap-2 text-3xl text-foreground">
        <TeamCrest name={fixture.home_team} className="size-8" />
        {fixture.home_team} <span className="text-muted-foreground">v</span> {fixture.away_team}
        <TeamCrest name={fixture.away_team} className="size-8" />
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {kickoff.toLocaleString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          hour: "2-digit",
          minute: "2-digit",
        })}
        {fixture.competition ? ` · ${fixture.competition}` : ""}
        {fixture.game_week != null ? ` · GW ${fixture.game_week}` : ""}
      </p>
      <div className="mt-5 flex gap-3">
        {blocks.map((b) => (
          <div
            key={b.l}
            className="min-w-[68px] rounded-lg border border-border/60 bg-secondary/40 px-3 py-2 text-center"
          >
            <div className="font-display text-4xl text-primary">
              {String(b.v).padStart(2, "0")}
            </div>
            <div className="text-[11px] uppercase tracking-widest text-muted-foreground">{b.l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
