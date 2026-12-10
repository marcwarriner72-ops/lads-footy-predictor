import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type GwRow = {
  user_id: string | null;
  display_name: string | null;
  game_week: number | null;
  points: number | null;
};

type PlayerForm = {
  userId: string;
  name: string;
  weeks: { week: number; points: number; rank: number; total: number }[];
  trend: number;
};

export function FormGuide({ currentUserId }: { currentUserId?: string | undefined }) {
  const { data: rows = [] } = useQuery({
    queryKey: ["game-week-table"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("game_week_table")
        .select("user_id, display_name, game_week, points")
        .order("points", { ascending: false });
      if (error) throw error;
      return data as GwRow[];
    },
  });

  const weeks = Array.from(
    new Set(rows.map((r) => r.game_week).filter((w): w is number => w !== null)),
  )
    .sort((a, b) => b - a)
    .slice(0, 5)
    .reverse();

  const players = new Map<string, PlayerForm>();
  for (const r of rows) {
    if (!r.user_id || r.game_week === null || !weeks.includes(r.game_week)) continue;
    if (!players.has(r.user_id)) {
      players.set(r.user_id, {
        userId: r.user_id,
        name: r.display_name ?? "Player",
        weeks: [],
        trend: 0,
      });
    }
    const inWeek = rows.filter((x) => x.game_week === r.game_week);
    const sorted = [...inWeek].sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
    players.get(r.user_id)!.weeks.push({
      week: r.game_week,
      points: r.points ?? 0,
      rank: sorted.findIndex((x) => x.user_id === r.user_id) + 1,
      total: sorted.length,
    });
  }

  const list = [...players.values()].map((p) => {
    p.weeks.sort((a, b) => a.week - b.week);
    p.trend = p.weeks.reduce((sum, w) => sum + w.points, 0);
    return p;
  });
  list.sort((a, b) => b.trend - a.trend);

  if (!list.length) return null;

  return (
    <Card className="mt-6 overflow-hidden p-0">
      <div className="flex items-baseline justify-between p-4">
        <h2 className="font-display text-2xl tracking-wide">FORM GUIDE</h2>
        <span className="text-xs text-muted-foreground">Last {weeks.length} game weeks</span>
      </div>
      <div className="border-t border-border/60">
        {list.map((p) => (
          <div
            key={p.userId}
            className={cn(
              "flex items-center gap-3 border-b border-border/40 px-4 py-3 last:border-0",
              p.userId === currentUserId && "bg-primary/10",
            )}
          >
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
            <div className="flex items-center gap-1.5">
              {weeks.map((w) => {
                const entry = p.weeks.find((x) => x.week === w);
                const won = entry?.rank === 1 && (entry?.points ?? 0) > 0;
                const top3 = !!entry && entry.rank <= 3 && !won;
                return (
                  <div key={w} className="text-center">
                    <div
                      className={cn(
                        "flex size-8 items-center justify-center rounded-md text-sm font-bold",
                        !entry && "bg-secondary/40 text-muted-foreground",
                        won && "bg-accent text-accent-foreground",
                        top3 && "bg-primary text-primary-foreground",
                        entry && !won && !top3 && "bg-secondary text-secondary-foreground",
                      )}
                      title={`GW ${w}${entry ? ` · ${entry.points} pts · ${entry.rank}/${entry.total}` : " · no points"}`}
                    >
                      {entry ? entry.points : "–"}
                    </div>
                    <div className="mt-1 text-[10px] text-muted-foreground">GW{w}</div>
                  </div>
                );
              })}
            </div>
            <span className="w-12 text-right font-display text-xl text-primary">{p.trend}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
