import { createFileRoute } from "@tanstack/react-router";
import { useStoredState } from "@/hooks/useStoredState";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LoadingScreen } from "@/components/LoadingScreen";
import { FormGuide } from "@/components/FormGuide";
import { useCurrentUser } from "@/hooks/useSession";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/table")({
  head: () => ({
    meta: [
      { title: "League table — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "See who is topping the score predictor league table this season." },
      { property: "og:title", content: "League table — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "See who is topping the score predictor league table this season." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TablePage,
});

type Row = {
  user_id: string | null;
  display_name: string | null;
  points: number | null;
  exact_scores: number | null;
  correct_outcomes: number | null;
  played: number | null;
  events_won?: number | null;
};

function TablePage() {
  const { data: user } = useCurrentUser();
  const [view, setView] = useStoredState<string>("table-view", "overall");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["league-table"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("league_table")
        .select("user_id, display_name, points, exact_scores, correct_outcomes, played, events_won")
        .order("points", { ascending: false });
      if (error) throw error;
      return data as Row[];
    },
  });

  const { data: gwRows = [] } = useQuery({
    queryKey: ["game-week-table"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("game_week_table")
        .select("user_id, display_name, game_week, points, exact_scores, correct_outcomes, played")
        .order("points", { ascending: false });
      if (error) throw error;
      return data as (Row & { game_week: number | null })[];
    },
  });

  const weeks = Array.from(
    new Set(gwRows.map((r) => r.game_week).filter((w): w is number => w !== null)),
  ).sort((a, b) => b - a);

  const visible: Row[] =
    view === "overall" ? rows : gwRows.filter((r) => String(r.game_week) === view);

  return (
    <AppShell>
      <h1 className="text-4xl text-foreground">League table</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {view === "overall"
          ? "Running total for the season, plus game weeks won."
          : `Standings for game week ${view}.`}
      </p>

      <div className="mt-6">
        <Select value={view} onValueChange={setView}>
          <SelectTrigger className="w-[200px] font-semibold">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="overall">Overall standings</SelectItem>
            {weeks.map((w) => (
              <SelectItem key={w} value={String(w)}>
                Game week {w}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingScreen label="Loading the table…" />
      ) : (
        <Card className="mt-6 overflow-hidden p-0">
          <div className="grid grid-cols-[2rem_1fr_2.5rem_2.5rem_3rem] gap-2 border-b-2 border-border px-4 py-3 text-xs font-bold uppercase tracking-wide text-muted-foreground sm:grid-cols-[2.5rem_1fr_4rem_4rem_4rem_4rem_4rem]">
            <span>#</span>
            <span>Player</span>
            <span className="text-right">P</span>
            <span className="hidden text-right sm:block">5s</span>
            <span className="hidden text-right sm:block">3s</span>
            <span className="text-right">Won</span>
            <span className="text-right">Pts</span>
          </div>
          {visible.length === 0 && (
            <div className="p-6 text-sm font-semibold text-muted-foreground">No players yet.</div>
          )}
          {visible.map((r, i) => (
            <div
              key={`${r.user_id}-${i}`}
              className={cn(
                "grid grid-cols-[2rem_1fr_2.5rem_2.5rem_3rem] items-center gap-2 border-b border-border/70 px-4 py-4 text-sm last:border-0 sm:grid-cols-[2.5rem_1fr_4rem_4rem_4rem_4rem_4rem] sm:px-5",
                i % 2 === 1 && "bg-row-stripe",
                r.user_id === user?.id && "bg-primary/15 ring-1 ring-inset ring-primary/40",
              )}
            >
              <span className="data-figure font-display text-lg text-foreground">{i + 1}</span>
              <span className="truncate font-bold text-foreground">{r.display_name}</span>
              <span className="data-figure text-right text-foreground">{r.played}</span>
              <span className="data-figure hidden text-right text-foreground sm:block">
                {r.exact_scores}
              </span>
              <span className="data-figure hidden text-right text-foreground sm:block">
                {r.correct_outcomes}
              </span>
              <span className="data-figure text-right text-foreground">
                {view === "overall" ? (r.events_won ?? 0) : "—"}
              </span>
              <span className="data-figure text-right font-display text-xl text-primary">
                {r.points}
              </span>
            </div>
          ))}
        </Card>
      )}

      <FormGuide currentUserId={user?.id} />
    </AppShell>
  );
}
