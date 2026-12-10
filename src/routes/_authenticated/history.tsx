import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useStoredState } from "@/hooks/useStoredState";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { LoadingScreen } from "@/components/LoadingScreen";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCurrentUser } from "@/hooks/useSession";
import { scorePrediction } from "@/lib/scoring";
import { TeamCrest } from "@/components/TeamCrest";

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({
    meta: [
      { title: "Your history — Guinness Drinkers Footy Predictor" },
      {
        name: "description",
        content: "Every past prediction, the final score and the points you earned, by game week.",
      },
      { property: "og:title", content: "Your history — Guinness Drinkers Footy Predictor" },
      {
        property: "og:description",
        content: "Every past prediction, the final score and the points you earned, by game week.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const { data: user } = useCurrentUser();
  const [selected, setSelected] = useStoredState<string | null>("history-week", null);

  const { data: fixtures = [], isLoading } = useQuery({
    queryKey: ["fixtures"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fixtures")
        .select("id, home_team, away_team, kickoff, home_score, away_score, game_week, competition")
        .order("kickoff", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: predictions = [] } = useQuery({
    queryKey: ["my-predictions", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("predictions")
        .select("fixture_id, home_score, away_score, is_joker")
        .eq("user_id", user!.id);
      if (error) throw error;
      return data;
    },
  });

  const { data: allPredictions = [] } = useQuery({
    queryKey: ["all-predictions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("predictions")
        .select("fixture_id, user_id, home_score, away_score, is_joker");
      if (error) throw error;
      return data;
    },
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ["all-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("player_directory");
      if (error) throw error;
      return data;
    },
  });

  const nameById = new Map(profiles.map((p) => [p.id, p.display_name]));
  const allByFixture = new Map<string, typeof allPredictions>();
  for (const p of allPredictions) {
    const list = allByFixture.get(p.fixture_id) ?? [];
    list.push(p);
    allByFixture.set(p.fixture_id, list);
  }

  const predByFixture = new Map(predictions.map((p) => [p.fixture_id, p]));
  const now = Date.now();
  const past = fixtures.filter((f) => new Date(f.kickoff).getTime() <= now);

  const groups = new Map<string, typeof past>();
  for (const f of past) {
    const key = f.game_week !== null ? String(f.game_week) : "none";
    const list = groups.get(key) ?? [];
    list.push(f);
    groups.set(key, list);
  }
  const orderedKeys = Array.from(groups.keys()).sort((a, b) => {
    if (a === "none") return 1;
    if (b === "none") return -1;
    return Number(b) - Number(a);
  });

  const pointsFor = (f: (typeof past)[number]) => {
    const p = predByFixture.get(f.id);
    if (!p || f.home_score === null || f.away_score === null) return null;
    return scorePrediction(p.home_score, p.away_score, f.home_score, f.away_score) * (p.is_joker ? 2 : 1);
  };

  const total = past.reduce((sum, f) => sum + (pointsFor(f) ?? 0), 0);

  const defaultKey = orderedKeys[0] ?? "all";
  const activeKey = selected ?? defaultKey;
  const visibleKeys =
    activeKey === "all" ? orderedKeys : orderedKeys.filter((k) => k === activeKey);
  const visiblePoints = visibleKeys.reduce(
    (sum, k) => sum + (groups.get(k) ?? []).reduce((s, f) => s + (pointsFor(f) ?? 0), 0),
    0,
  );
  const labelFor = (key: string) => (key === "none" ? "Other fixtures" : `Game week ${key}`);

  return (
    <AppShell>
      <h1 className="text-4xl text-foreground">Your history</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Past predictions, final scores and the points they earned.
      </p>

      {isLoading ? (
        <LoadingScreen label="Loading your history…" />
      ) : past.length === 0 ? (
        <Card className="mt-8 p-8 text-center text-sm text-muted-foreground">
          Nothing here yet — your settled games will appear once fixtures kick off.
        </Card>
      ) : (
        <>
          <Card className="mt-6 space-y-4 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm uppercase tracking-wide text-muted-foreground">
                Showing
              </span>
              <Select value={activeKey} onValueChange={setSelected}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All game weeks</SelectItem>
                  {orderedKeys.map((key) => (
                    <SelectItem key={key} value={key}>
                      {labelFor(key)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between border-t border-border/60 pt-3">
              <span className="text-sm uppercase tracking-wide text-muted-foreground">
                {activeKey === "all" ? "Overall points" : "Points this week"}
              </span>
              <span className="font-display text-3xl text-primary">
                {activeKey === "all" ? total : visiblePoints}
              </span>
            </div>
            {activeKey !== "all" && (
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Overall points</span>
                <span className="font-semibold text-foreground">{total}</span>
              </div>
            )}
          </Card>

          {visibleKeys.map((key) => {
            const list = groups.get(key)!;
            const weekPoints = list.reduce((sum, f) => sum + (pointsFor(f) ?? 0), 0);
            return (
              <section key={key} className="mt-8 space-y-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-2xl text-muted-foreground">{labelFor(key)}</h2>
                  <span className="text-sm font-semibold text-primary">{weekPoints} pts</span>
                </div>
                {list.map((f) => {
                  const p = predByFixture.get(f.id);
                  const pts = pointsFor(f);
                  return (
                    <Card key={f.id} className="flex flex-wrap items-center gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-semibold">
                          <TeamCrest name={f.home_team} className="size-6" />
                          {f.home_team}
                          <span className="text-muted-foreground">v</span>
                          <TeamCrest name={f.away_team} className="size-6" />
                          {f.away_team}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {f.competition && <>{f.competition} · </>}
                          {new Date(f.kickoff).toLocaleString()}
                        </div>
                      </div>
                      <div className="font-display text-2xl">
                        {f.home_score !== null && f.away_score !== null
                          ? `${f.home_score} – ${f.away_score}`
                          : "TBC"}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        You: {p ? `${p.home_score}–${p.away_score}` : "no pick"}
                      </div>
                      {p?.is_joker && (
                        <Badge className="bg-accent font-bold text-accent-foreground">Joker ×2</Badge>
                      )}
                      {pts !== null && (
                        <Badge variant={pts > 0 ? "default" : "secondary"}>{pts} pts</Badge>
                      )}

                      {f.home_score !== null && f.away_score !== null && (
                        <div className="w-full border-t border-border/60 pt-3">
                          <div className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                            Everyone's predictions
                          </div>
                          <div className="grid gap-1 sm:grid-cols-2">
                            {(allByFixture.get(f.id) ?? [])
                              .slice()
                              .sort((a, b) =>
                                (nameById.get(a.user_id) ?? "").localeCompare(
                                  nameById.get(b.user_id) ?? "",
                                ),
                              )
                              .map((op) => {
                                const opPts = scorePrediction(
                                  op.home_score,
                                  op.away_score,
                                  f.home_score!,
                                  f.away_score!,
                                ) * (op.is_joker ? 2 : 1);
                                return (
                                  <div
                                    key={op.user_id}
                                    className="flex items-center justify-between gap-2 text-sm"
                                  >
                                    <span className="truncate text-muted-foreground">
                                      {nameById.get(op.user_id) ?? "Player"}
                                    </span>
                                    <span className="flex items-center gap-2">
                                      {op.is_joker && (
                                        <Badge className="bg-accent px-1.5 text-[10px] font-bold text-accent-foreground">Joker ×2</Badge>
                                      )}
                                      <span className="font-semibold">
                                        {op.home_score}–{op.away_score}
                                      </span>
                                      <Badge variant={opPts > 0 ? "default" : "secondary"}>
                                        {opPts}
                                      </Badge>
                                    </span>
                                  </div>
                                );
                              })}
                            {(allByFixture.get(f.id) ?? []).length === 0 && (
                              <div className="text-sm text-muted-foreground">
                                No predictions were made.
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </section>
            );
          })}
        </>
      )}
    </AppShell>
  );
}
