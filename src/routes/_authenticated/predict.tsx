import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useStoredState } from "@/hooks/useStoredState";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { AutoPickSettings } from "@/components/AutoPickSettings";
import { ShareRecapDialog, type RecapRow } from "@/components/ShareRecapDialog";
import { LoadingScreen } from "@/components/LoadingScreen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useCurrentUser } from "@/hooks/useSession";
import { scorePrediction } from "@/lib/scoring";
import { activeUpcoming } from "@/lib/fixture-selection";
import { cn } from "@/lib/utils";
import { Clock, Zap } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TeamCrest } from "@/components/TeamCrest";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";


export const Route = createFileRoute("/_authenticated/predict")({
  head: () => ({
    meta: [
      { title: "Your predictions — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "Enter your scoreline predictions before kick-off and track the points you earned." },
      { property: "og:title", content: "Your predictions — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "Enter your scoreline predictions before kick-off and track the points you earned." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PredictPage,
});

type Fixture = {
  id: string;
  home_team: string;
  away_team: string;
  kickoff: string;
  home_score: number | null;
  away_score: number | null;
  game_week: number | null;
  competition: string | null;
  is_active?: boolean;
};

function dayKeyOf(iso: string) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
}

function dayBanner(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/London",
  });
}

/** Ticks every second so countdowns and kick-off locks update live. */
function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(minutes)}m`;
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  return `${minutes}m ${pad(seconds)}s`;
}

function KickoffCountdown({ kickoff }: { kickoff: string }) {
  const now = useNow();
  const remaining = new Date(kickoff).getTime() - now;

  if (remaining <= 0) {
    return (
      <span className="status-live">
        <span className="size-2 animate-pulse rounded-full bg-current" />
        Live Match in Progress
      </span>
    );
  }

  const urgent = remaining < 60 * 60 * 1000;
  return (
    <span className={cn("status-upcoming", urgent && "ring-2 ring-status-upcoming/40")}>
      <Clock className="size-3.5" />
      Kicks off in {formatCountdown(remaining)}
    </span>
  );
}

function groupByDay(list: Fixture[]): Array<[string, Fixture[]]> {
  const map = new Map<string, Fixture[]>();
  for (const f of list) {
    const key = dayKeyOf(f.kickoff);
    const existing = map.get(key);
    if (existing) existing.push(f);
    else map.set(key, [f]);
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

function PredictPage() {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();

  const { data: fixtures = [], isLoading } = useQuery({
    queryKey: ["fixtures"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fixtures")
        .select("id, home_team, away_team, kickoff, home_score, away_score, game_week, competition, is_active")
        .order("kickoff", { ascending: true });
      if (error) throw error;
      return data as Fixture[];
    },
  });

  const { data: predictions = [] } = useQuery({
    queryKey: ["my-predictions", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("predictions")
        .select("fixture_id, home_score, away_score, is_joker, is_auto_pick, is_auto_joker")
        .eq("user_id", user!.id);
      if (error) throw error;
      return data;
    },
  });

  const { data: profileName } = useQuery({
    queryKey: ["my-display-name", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("display_name").eq("id", user!.id).maybeSingle();
      return data?.display_name ?? null;
    },
  });

  const { data: jokerWindows = [], isPending: jokerWindowsPending, isError: jokerWindowsError } = useQuery({
    queryKey: ["joker-reselection-windows", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase.from("joker_reselection_windows")
        .select("game_week, deadline").eq("user_id", user.id);
      if (error) throw error;
      return data;
    },
  });

  const [week, setWeek] = useStoredState<string>("predict-week", "all");
  const weeks = Array.from(
    new Set(fixtures.map((f) => f.game_week).filter((w): w is number => w !== null)),
  ).sort((a, b) => b - a);
  const visibleFixtures = (
    week === "all" ? fixtures : fixtures.filter((f) => String(f.game_week) === week)
  )
    .slice()
    .sort((a, b) => (b.game_week ?? 0) - (a.game_week ?? 0));

  const predByFixture = new Map(predictions.map((p) => [p.fixture_id, p]));
  const weekByFixture = new Map(fixtures.map((f) => [f.id, f.game_week]));
  const jokerByWeek = new Map<number, string>();
  for (const p of predictions) {
    const gw = weekByFixture.get(p.fixture_id);
    if (p.is_joker && gw != null) jokerByWeek.set(gw, p.fixture_id);
  }
  const now = useNow();
  const allUpcoming = activeUpcoming(fixtures, now);
  const upcoming = (week === "all" ? allUpcoming : allUpcoming.filter((f) => String(f.game_week) === week))
    .slice()
    .sort((a, b) => (a.game_week ?? 0) - (b.game_week ?? 0) || a.kickoff.localeCompare(b.kickoff));
  const upcomingWeeks = Array.from(new Set(upcoming.map((f) => f.game_week)));
  const past = visibleFixtures.filter((f) => f.game_week !== null && new Date(f.kickoff).getTime() <= now).reverse();

  const [settledWeek, setSettledWeek] = useStoredState<string | null>("predict-settled-week", null);
  const settledWeeks = Array.from(
    new Set(past.map((f) => f.game_week).filter((w): w is number => w !== null)),
  ).sort((a, b) => b - a);
  const settledWeekKey = settledWeek ?? (settledWeeks[0] !== undefined ? String(settledWeeks[0]) : "all");
  const visiblePast =
    settledWeekKey === "all"
      ? past
      : past.filter((f) => String(f.game_week) === settledWeekKey);

  return (
    <AppShell>
      <AutoPickSettings className="mb-4 p-4" />
      <h1 className="text-4xl text-foreground">Predictions</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        5 pts exact score · 3 pts correct result · 1 pt for one team's goals right
      </p>
      <p className="mt-1 text-sm text-accent">
        Joker: pick one match per game week to score double.
      </p>
      {jokerWindows.map((window) => (
        <p key={window.game_week} className="mt-3 text-sm font-semibold text-accent">
          {now < Date.parse(window.deadline)
            ? `GW${window.game_week}: your joker has been reset. Choose an upcoming match before ${new Date(window.deadline).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} (UK time).`
            : `GW${window.game_week}: your one-off joker change window has closed.`}
        </p>
      ))}

      {weeks.length > 0 && (
        <div className="mt-6">
          <Select value={week} onValueChange={setWeek}>
            <SelectTrigger className="w-[200px] font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All game weeks</SelectItem>
              {weeks.map((w) => (
                <SelectItem key={w} value={String(w)}>
                  Game week {w}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {!isLoading && fixtures.length > 0 && visibleFixtures.length === 0 && (
        <Card className="mt-6 p-8 text-center text-sm text-muted-foreground">
          No fixtures in this game week.
        </Card>
      )}

      {isLoading && <LoadingScreen label="Loading fixtures…" />}

      {!isLoading && upcoming.length === 0 && (
        <p className="mt-8 text-sm text-muted-foreground">No active matches open for predictions. The next game week is awaiting selection.</p>
      )}

      {!isLoading && fixtures.length === 0 && (
        <Card className="mt-8 p-8 text-center text-sm text-muted-foreground">
          No fixtures yet. An admin needs to add some.
        </Card>
      )}

      {upcoming.length > 0 && (
        <section className="mt-8 space-y-7">
          {upcomingWeeks.map((gw) => {
            const weekFixtures = upcoming.filter((f) => f.game_week === gw);
            return (
          <div key={gw ?? "none"} className="space-y-7">
          <h2 className="text-2xl font-bold text-foreground">Game week {gw} · {weekFixtures.length} open matches</h2>
          {groupByDay(weekFixtures).map(([dayKey, dayFixtures]) => (
            <div key={dayKey} className="space-y-4">
              <div className="glass-card flex items-baseline gap-3 rounded-xl px-4 py-2">
                <span className="font-display text-lg tracking-wide text-primary">
                  {dayBanner(dayFixtures[0]!.kickoff)}
                </span>
                <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  {dayFixtures.length} {dayFixtures.length === 1 ? "match" : "matches"}
                </span>
              </div>
          {dayFixtures.map((f) => {
            const jokerWeek =
              f.game_week !== null
                ? jokerByWeek.get(f.game_week)
                : undefined;
            const jokerFixture = jokerWeek ? fixtures.find((x) => x.id === jokerWeek) : undefined;
            const jokerLocked =
              !!jokerFixture && new Date(jokerFixture.kickoff).getTime() <= now;
            return (
              <PredictionRow
                key={`${f.id}-${jokerWeek ?? "none"}-${predByFixture.get(f.id)?.home_score ?? "empty"}-${predByFixture.get(f.id)?.away_score ?? "empty"}`}
                fixture={f}
                existing={predByFixture.get(f.id) ?? null}
                userId={user?.id}
                jokerFixtureThisWeek={jokerWeek ?? null}
                jokerLockedThisWeek={jokerLocked}
                jokerDeadline={jokerWindows.find((window) => window.game_week === f.game_week)?.deadline ?? null}
                jokerWindowUnavailable={jokerWindowsPending || jokerWindowsError}
                jokerFixtureLabel={
                  jokerFixture ? `${jokerFixture.home_team} v ${jokerFixture.away_team}` : null
                }
                onSaved={() => queryClient.invalidateQueries({ queryKey: ["my-predictions"] })}
              />

            );
          })}
            </div>
          ))}
          </div>
            );
          })}
        </section>
      )}

      {past.length > 0 && (
        <section className="mt-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-foreground">Locked & settled</h2>
            <Select value={settledWeekKey} onValueChange={setSettledWeek}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All game weeks</SelectItem>
                {settledWeeks.map((w) => (
                  <SelectItem key={w} value={String(w)}>
                    Game week {w}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(() => {
            if (settledWeekKey === "all") return null;
            const gw = Number(settledWeekKey);
            const all = fixtures.filter((f) => f.game_week === gw).sort((a, b) => a.kickoff.localeCompare(b.kickoff));
            const done = all.length > 0 && all.every((f) => f.home_score !== null && f.away_score !== null);
            const rows: RecapRow[] = all.map((f) => {
              const p = predByFixture.get(f.id);
              return {
                home: f.home_team,
                away: f.away_team,
                predicted: p ? `${p.home_score}–${p.away_score}` : null,
                actual: `${f.home_score ?? "-"}–${f.away_score ?? "-"}`,
                points: p && done ? scorePrediction(p.home_score, p.away_score, f.home_score!, f.away_score!) * (p.is_joker ? 2 : 1) : 0,
                joker: !!p?.is_joker,
                autoPick: !!p?.is_auto_pick,
                autoJoker: !!p?.is_auto_joker,
              };
            });
            const total = rows.reduce((s, r) => s + r.points, 0);
            return (
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="font-display text-lg text-foreground">Game week {gw} summary</div>
                  <div className="text-sm text-muted-foreground">
                    {done ? `${total} points from ${all.length} matches` : "Recap unlocks when every match has finished"}
                  </div>
                </div>
                {done && <ShareRecapDialog name={profileName ?? "Player"} gameWeek={gw} rows={rows} />}
              </Card>
            );
          })()}
          {visiblePast.map((f) => {
            const p = predByFixture.get(f.id);
            const finished = f.home_score !== null && f.away_score !== null;
            // No pick submitted before kick-off: treated as X–X and scores 0 points.
            const missed = !p;
            const pts = finished ? (p ? scorePrediction(p.home_score, p.away_score, f.home_score!, f.away_score!) * (p.is_joker ? 2 : 1) : 0) : null;
            return (
              <Card
                key={f.id}
                className={cn(
                  "flex flex-wrap items-center gap-3 p-4 sm:gap-4 sm:p-5",
                  "odd:bg-card even:bg-row-stripe",
                  missed && "border-2 border-status-missed/70",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-foreground sm:text-base">
                    <span className="flex flex-wrap items-center gap-2">
                      <TeamCrest name={f.home_team} className="size-6" />
                      {f.home_team}
                      <span className="font-semibold text-muted-foreground">v</span>
                      <TeamCrest name={f.away_team} className="size-6" />
                      {f.away_team}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-muted-foreground">
                    {f.competition && <>{f.competition} · </>}
                    {f.game_week !== null && <>GW {f.game_week} · </>}
                    {new Date(f.kickoff).toLocaleString()}
                  </div>
                </div>
                <div className="data-figure font-display text-2xl text-foreground">
                  {finished ? `${f.home_score} – ${f.away_score}` : "TBC"}
                </div>
                {missed ? (
                  <span className="status-missed data-figure">You: X – X</span>
                ) : (
                  <div className="data-figure text-sm text-foreground">
                    You: {p!.home_score}–{p!.away_score}
                  </div>
                )}
                {missed && <span className="status-missed">Missed pick</span>}
                {p?.is_auto_pick && (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">Auto</Badge>
                )}
                {p?.is_joker && (
                  <Badge className="bg-accent font-bold text-accent-foreground">Joker ×2</Badge>
                )}
                {p?.is_auto_joker && (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">Auto-Joker</Badge>
                )}
                {finished ? (
                  <div className="flex items-center gap-2">
                    <span className="status-ft">FT</span>
                    <Badge
                      variant={pts && pts > 0 ? "default" : "secondary"}
                      className={cn(
                        "data-figure",
                        missed && "bg-status-missed-surface text-status-missed",
                      )}
                    >
                      {pts} pts
                    </Badge>
                  </div>
                ) : (
                  <span className="status-live">
                    <span className="size-2 animate-pulse rounded-full bg-current" />
                    Live Match in Progress
                  </span>
                )}
              </Card>
            );
          })}
        </section>
      )}
    </AppShell>
  );
}

function PredictionRow({
  fixture,
  existing,
  userId,
  jokerFixtureThisWeek,
  jokerLockedThisWeek,
  jokerFixtureLabel,
  jokerDeadline,
  jokerWindowUnavailable,
  onSaved,
}: {
  fixture: Fixture;
  existing: { home_score: number; away_score: number; is_joker: boolean } | null;
  userId: string | undefined;
  jokerFixtureThisWeek: string | null;
  jokerLockedThisWeek: boolean;
  jokerFixtureLabel?: string | null;
  jokerDeadline: string | null;
  jokerWindowUnavailable: boolean;
  onSaved: () => void;
}) {
  const [home, setHome] = useState(existing ? String(existing.home_score) : "");
  const [away, setAway] = useState(existing ? String(existing.away_score) : "");
  const [joker, setJoker] = useState(existing?.is_joker ?? false);
  const [saving, setSaving] = useState(false);
  const [confirmMove, setConfirmMove] = useState(false);
  const now = useNow();
  // The instant the countdown hits zero the match is live and editing is locked.
  const locked = new Date(fixture.kickoff).getTime() <= now;

  const jokerUsedOnOtherFixture = !!jokerFixtureThisWeek && jokerFixtureThisWeek !== fixture.id;
  // You can move your joker between matches right up to kick-off; once the
  // match you played it on has started, it's locked in for that game week.
  const jokerAllowed =
    !locked && !jokerWindowUnavailable && fixture.game_week !== null
    && (jokerDeadline === null || now < Date.parse(jokerDeadline))
    && !(jokerUsedOnOtherFixture && jokerLockedThisWeek);

  function toggleJoker() {
    if (!joker && jokerUsedOnOtherFixture) {
      setConfirmMove(true);
      return;
    }
    setJoker((v) => !v);
  }




  async function save() {
    if (!userId) return;
    const h = Number(home);
    const a = Number(away);
    if (!Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0) {
      toast.error("Enter two whole numbers");
      return;
    }
    setSaving(true);
    // A closed joker window must not strip an existing joker when saving a score edit.
    const playJoker = jokerAllowed ? joker : existing?.is_joker ?? false;

    // Only one joker per game week: clear any previous joker in this week first.
    if (playJoker && fixture.game_week !== null && jokerFixtureThisWeek && jokerFixtureThisWeek !== fixture.id) {
      const { error: clearError } = await supabase
        .from("predictions")
        .update({ is_joker: false })
        .eq("user_id", userId)
        .eq("fixture_id", jokerFixtureThisWeek);
      if (clearError) {
        setSaving(false);
        toast.error(clearError.message);
        return;
      }
    }

    const { error } = await supabase.from("predictions").upsert(
      {
        fixture_id: fixture.id,
        user_id: userId,
        home_score: h,
        away_score: a,
        is_joker: playJoker,
      },
      { onConflict: "fixture_id,user_id" },
    );
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(joker && jokerAllowed ? "Prediction saved — joker played" : "Prediction saved");
    onSaved();
  }

  return (
    <Card className={cn("p-4 sm:p-5", locked && "border-2 border-status-live/60")}>
      <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
        {fixture.competition && <>{fixture.competition} · </>}
        {fixture.game_week !== null && <>GW {fixture.game_week} · </>}
        {new Date(fixture.kickoff).toLocaleString()}
      </div>
      <div className="mt-2.5">
        <KickoffCountdown kickoff={fixture.kickoff} />
      </div>
      <div className="mt-4 flex items-center gap-2 border-t border-border/60 pt-4 sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
          <span className="truncate text-sm font-bold text-foreground sm:text-base">
            {fixture.home_team}
          </span>
          <TeamCrest name={fixture.home_team} />
        </div>
        <Input
          className={cn(
            "data-figure h-12 w-14 rounded-lg border-2 border-input bg-secondary text-center text-xl text-foreground shadow-[inset_0_2px_6px_rgba(0,0,0,0.25)] disabled:opacity-100",
            locked && !existing && "border-status-missed bg-status-missed-surface text-status-missed",
          )}
          inputMode="numeric"
          disabled={locked}
          value={locked && !existing ? "X" : home}
          onChange={(e) => setHome(e.target.value.replace(/\D/g, "").slice(0, 2))}
          aria-label={`${fixture.home_team} goals`}
        />
        <span className="font-bold text-muted-foreground">v</span>
        <Input
          className={cn(
            "data-figure h-12 w-14 rounded-lg border-2 border-input bg-secondary text-center text-xl text-foreground shadow-[inset_0_2px_6px_rgba(0,0,0,0.25)] disabled:opacity-100",
            locked && !existing && "border-status-missed bg-status-missed-surface text-status-missed",
          )}
          inputMode="numeric"
          disabled={locked}
          value={locked && !existing ? "X" : away}
          onChange={(e) => setAway(e.target.value.replace(/\D/g, "").slice(0, 2))}
          aria-label={`${fixture.away_team} goals`}
        />
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <TeamCrest name={fixture.away_team} />
          <span className="truncate text-sm font-bold text-foreground sm:text-base">
            {fixture.away_team}
          </span>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={toggleJoker}
          disabled={!jokerAllowed}
          className={cn(
            "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors",
            joker && jokerAllowed
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border text-muted-foreground hover:text-foreground",
            !jokerAllowed && "cursor-not-allowed opacity-50",
          )}
          title={
            jokerDeadline !== null && now >= Date.parse(jokerDeadline)
              ? "Your one-off joker change window has closed"
              : fixture.game_week === null
              ? "Joker needs a game week on the fixture"
              : jokerUsedOnOtherFixture && jokerLockedThisWeek
                ? "Joker locked — the match you played it on has kicked off"
                : jokerUsedOnOtherFixture
                  ? "Move your joker here — it'll come off your other pick"
                  : "Double your points on this match"
          }

        >
          <Zap className="size-3.5" />
          Joker ×2
        </Button>
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "text-xs font-semibold",
              locked && !existing
                ? "status-missed"
                : "text-muted-foreground",
            )}
          >
            {locked
              ? existing
                ? "Locked — match under way"
                : "Missed — X – X, 0 pts"
              : existing
                ? "Saved — edit until kick-off"
                : "Not predicted yet"}
          </span>
          <Button size="sm" onClick={save} disabled={locked || saving || !home || !away}>
            {existing ? "Update" : "Save"}
          </Button>
        </div>
      </div>
      <AlertDialog open={confirmMove} onOpenChange={setConfirmMove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move your joker to this match?</AlertDialogTitle>
            <AlertDialogDescription>
              Your joker is currently on{" "}
              <span className="font-semibold">{jokerFixtureLabel ?? "another match"}</span>. Moving it
              to {fixture.home_team} v {fixture.away_team} takes the double points off that match. It
              locks in once this match kicks off.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it where it is</AlertDialogCancel>
            <AlertDialogAction onClick={() => setJoker(true)}>Move joker here</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}


