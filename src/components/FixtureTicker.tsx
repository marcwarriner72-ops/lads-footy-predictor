import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { TeamCrest } from "@/components/TeamCrest";

type Fixture = {
  id: string;
  home_team: string;
  away_team: string;
  kickoff: string;
  game_week: number | null;
  competition: string | null;
};

function formatKickoff(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function FixtureTicker({ embedded = false }: { embedded?: boolean } = {}) {
  const shell = embedded
    ? "min-w-0 flex-1 overflow-hidden"
    : "glass-card fixed inset-x-0 bottom-0 z-30 rounded-none border-x-0";
  const { data } = useQuery({
    queryKey: ["fixtures", "ticker-next-round"],
    refetchInterval: 60_000,
    queryFn: async (): Promise<{ week: number | null; fixtures: Fixture[] }> => {
      const { data, error } = await supabase
        .from("fixtures")
        .select("id, home_team, away_team, kickoff, game_week, competition")
        .eq("is_active", true)
        .gt("kickoff", new Date().toISOString())
        .order("kickoff", { ascending: true })
        .limit(40);
      if (error || !data?.length) return { week: null, fixtures: [] };
      const week = data[0]?.game_week ?? null;
      const fixtures = week == null ? data.slice(0, 10) : data.filter((f) => f.game_week === week);
      return { week, fixtures };
    },
  });

  const fixtures = data?.fixtures ?? [];

  if (!fixtures.length) {
    return (
      <div className={shell}>
        <div className="flex items-stretch">
          <div className="flex shrink-0 items-center bg-primary px-3 text-[11px] font-bold uppercase tracking-widest text-primary-foreground">
            Fixtures
          </div>
          <div className="flex-1 px-4 py-2 text-sm text-muted-foreground">
            No current fixtures
          </div>
        </div>
      </div>
    );
  }

  const items = [...fixtures, ...fixtures];

  return (
    <div className={shell}>
      <div className="flex items-stretch">
        <div className="flex shrink-0 items-center bg-primary px-3 text-[11px] font-bold uppercase tracking-widest text-primary-foreground">
          {data?.week != null ? `GW ${data.week}` : "Next up"}
        </div>
        <div className="group relative flex-1 overflow-hidden">
          <div className="flex w-max animate-ticker items-center gap-8 py-2 group-hover:[animation-play-state:paused]">
            {items.map((f, i) => (
              <span key={`${f.id}-${i}`} className="flex items-center gap-2 whitespace-nowrap text-sm">
                <TeamCrest name={f.home_team} className="size-4" />
                <span className="font-semibold">{f.home_team}</span>
                <span className="text-muted-foreground">v</span>
                <TeamCrest name={f.away_team} className="size-4" />
                <span className="font-semibold">{f.away_team}</span>
                <span className="text-xs text-accent">{formatKickoff(f.kickoff)}</span>
                {f.competition && (
                  <span className="text-xs text-muted-foreground">· {f.competition}</span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
