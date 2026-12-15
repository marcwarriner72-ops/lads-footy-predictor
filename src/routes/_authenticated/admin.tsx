import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ListChecks, Plus, Search, Upload } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useStoredState } from "@/hooks/useStoredState";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCurrentUser, useIsAdmin } from "@/hooks/useSession";
import { deletePlayer, clearAllFixtures, getFixtureClearStatus } from "@/lib/admin.functions";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { listFixturePredictions, overridePrediction } from "@/lib/admin-predictions.functions";
import {
  getReminderSettings,
  setReminderSettings,
  sendMatchReminders,
} from "@/lib/match-reminders.functions";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { sendCustomPush } from "@/lib/admin-push.functions";

function ExportHistoryCard() {
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState("");

  async function fetchAll(table: string) {
    const rows: unknown[] = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from(table)
        .select("*")
        .range(from, from + pageSize - 1);
      if (error) throw new Error(`${table}: ${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }
    return rows;
  }

  async function exportHistory() {
    setBusy(true);
    setSummary("");
    try {
      const tables = [
        "profiles",
        "predictions",
        "fixtures",
        "messages",
        "user_roles",
        "competitions",
        "app_settings",
        "league_table",
        "game_week_table",
      ];
      const data: Record<string, unknown> = {
        exportedAt: new Date().toISOString(),
        source: "lads-footy-predictor.vercel.app admin export",
      };
      const counts: string[] = [];
      for (const table of tables) {
        try {
          const rows = await fetchAll(table);
          data[table] = rows;
          counts.push(`${table}: ${rows.length}`);
        } catch (e) {
          data[`${table}_error`] = e instanceof Error ? e.message : String(e);
          counts.push(`${table}: failed`);
        }
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const file = new File([blob], "footy-history-export.json", { type: "application/json" });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files: File[]; title: string }) => Promise<void>;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: "Footy history export" });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "footy-history-export.json";
        a.click();
        URL.revokeObjectURL(url);
      }
      setSummary(counts.join(" · "));
      toast.success("History export ready — send the file to Marc 2");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4">
      <h2 className="font-bold">Export history for Firebase move</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Downloads players, predictions, fixtures, messages and tables as one JSON file.
        Send that file to Marc 2 so your history and totals come across to the new app.
      </p>
      {summary && <p className="mt-3 text-sm font-medium">{summary}</p>}
      <Button className="mt-4" disabled={busy} onClick={exportHistory}>
        {busy ? "Exporting…" : "Export history"}
      </Button>
    </Card>
  );
}

function ClearFixturesCard() {
  const qc = useQueryClient();
  const getStatus = useServerFn(getFixtureClearStatus);
  const clear = useServerFn(clearAllFixtures);
  const [status, setStatus] = useState<{ fixtures: number; predictions: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setWarning("");
    setBusy(true);
    try {
      const s = await getStatus();
      setStatus(s);
      if (s.predictions > 0) {
        setWarning(`Can't clear: predictions exist (${s.predictions}) for these fixtures. Nothing was deleted.`);
      } else {
        setOpen(true);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    try {
      const r = await clear();
      if (!r.ok) {
        setWarning(`Can't clear: predictions exist (${r.predictions}) for these fixtures. Nothing was deleted.`);
      } else {
        toast.success("All fixtures cleared");
        setStatus({ fixtures: 0, predictions: 0 });
        qc.invalidateQueries();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  return (
    <Card className="border-destructive/50 p-4">
      <h2 className="font-bold text-destructive">Danger zone</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Removes every stored fixture so you can upload a fresh set. Players, predictions, points and settings are never touched.
        {status && ` Fixtures stored: ${status.fixtures}.`}
      </p>
      {warning && (
        <p role="alert" className="mt-3 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm font-medium text-destructive">
          {warning}
        </p>
      )}
      <Button variant="destructive" className="mt-4" disabled={busy} onClick={start}>
        Clear all fixtures
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all fixtures?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure? This will delete all {status?.fixtures ?? 0} fixtures and can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => { e.preventDefault(); void confirm(); }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function PushMessageCard() {
  const send = useServerFn(sendCustomPush);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await send({ data: { title, body } });
      toast.success(`Sent to ${r.sent} of ${r.devices} devices`);
      setTitle("");
      setBody("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="p-4">
      <h2 className="text-2xl">Send a push notification</h2>
      <p className="text-sm text-muted-foreground">Goes to every player who has turned on reminders.</p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="space-y-1">
          <Label htmlFor="push-title">Title</Label>
          <Input id="push-title" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="push-body">Message</Label>
          <Textarea id="push-body" required maxLength={300} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send notification"}</Button>
      </form>
    </Card>
  );
}

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "Add fixtures and enter final scores for the prediction league." },
      { property: "og:title", content: "Admin — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "Add fixtures and enter final scores for the prediction league." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const [home, setHome] = useState("");
  const [away, setAway] = useState("");
  const [kickoff, setKickoff] = useState("");
  const [gameWeek, setGameWeek] = useState("");
  const [competition, setCompetition] = useState("");
  const [newCompetition, setNewCompetition] = useState("");
  const notifyReminders = useServerFn(sendMatchReminders);
  const fireReminders = (gw: number | null) => {
    void notifyReminders({ data: { gameWeek: gw } }).catch(() => {});
  };

  const { data: competitions = [] } = useQuery({
    queryKey: ["competitions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competitions")
        .select("id, name")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: fixtures = [] } = useQuery({
    queryKey: ["fixtures"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fixtures")
        .select("id, home_team, away_team, kickoff, home_score, away_score, game_week, competition")
        .order("kickoff", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  async function addFixture(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("fixtures").insert({
      home_team: home.trim(),
      away_team: away.trim(),
      kickoff: new Date(kickoff).toISOString(),
      game_week: gameWeek ? Number(gameWeek) : null,
      competition: competition || null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Fixture added");
    fireReminders(gameWeek ? Number(gameWeek) : null);
    setHome("");
    setAway("");
    setKickoff("");
    setGameWeek("");
    queryClient.invalidateQueries({ queryKey: ["fixtures"] });
  }

  async function addCompetition() {
    const name = newCompetition.trim();
    if (!name) return;
    const { error } = await supabase.from("competitions").insert({ name, sort_order: 500 });
    if (error) {
      toast.error(error.message);
      return;
    }
    setNewCompetition("");
    setCompetition(name);
    toast.success("Competition added");
    queryClient.invalidateQueries({ queryKey: ["competitions"] });
  }

  const [fixtureWeek, setFixtureWeek] = useState<string>("latest");
  const fixtureWeeks = Array.from(
    new Set(fixtures.map((f) => f.game_week).filter((w): w is number => w !== null)),
  ).sort((a, b) => b - a);
  const [tab, setTab] = useStoredState<string>("admin-tab", "fixtures");
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const effectiveWeek =
    fixtureWeek === "latest" ? (fixtureWeeks[0] !== undefined ? String(fixtureWeeks[0]) : "all") : fixtureWeek;
  const q = search.trim().toLowerCase();
  const visibleFixtures = (
    effectiveWeek === "all"
      ? fixtures
      : fixtures.filter((f) => String(f.game_week) === effectiveWeek)
  )
    .filter(
      (f) =>
        !q ||
        `${f.home_team} ${f.away_team} ${f.competition ?? ""}`.toLowerCase().includes(q),
    )
    .slice()
    .sort(
      (a, b) =>
        (b.game_week ?? 0) - (a.game_week ?? 0) ||
        new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime(),
    );
  const pendingCount = visibleFixtures.filter((f) => f.home_score === null).length;



  if (!isAdmin) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted-foreground">
          You need admin access to manage fixtures.
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-4xl text-foreground">Admin</h1>

      <Tabs value={tab} onValueChange={setTab} className="mt-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="fixtures">Scores</TabsTrigger>
          <TabsTrigger value="tools">Tools</TabsTrigger>
          <TabsTrigger value="players">Players</TabsTrigger>
        </TabsList>

        <TabsContent value="fixtures" className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[9rem] flex-1 space-y-1">
              <Label htmlFor="fw">Game week</Label>
              <Select value={effectiveWeek} onValueChange={setFixtureWeek}>
                <SelectTrigger id="fw"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All weeks</SelectItem>
                  {fixtureWeeks.map((w) => (
                    <SelectItem key={w} value={String(w)}>Game week {w}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-[9rem] flex-[2] space-y-1">
              <Label htmlFor="fs">Search</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="fs" className="pl-8" placeholder="Team or league" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
          </div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">
            {visibleFixtures.length} {visibleFixtures.length === 1 ? "match" : "matches"} · {pendingCount} awaiting result
          </p>

          <Collapsible open={addOpen} onOpenChange={setAddOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="outline" className="w-full justify-between">
                <span className="flex items-center gap-2"><Plus className="h-4 w-4" /> Add new fixture</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${addOpen ? "rotate-180" : ""}`} />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-3">
      <Card className="p-4">
        <form onSubmit={addFixture} className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="h">Home team</Label>
            <Input id="h" required value={home} onChange={(e) => setHome(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="a">Away team</Label>
            <Input id="a" required value={away} onChange={(e) => setAway(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="k">Kick-off</Label>
            <Input
              id="k"
              type="datetime-local"
              required
              value={kickoff}
              onChange={(e) => setKickoff(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>League / cup</Label>
            <Select value={competition} onValueChange={setCompetition}>
              <SelectTrigger>
                <SelectValue placeholder="Select competition" />
              </SelectTrigger>
              <SelectContent>
                {competitions.map((c) => (
                  <SelectItem key={c.id} value={c.name}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="gw">Game week</Label>
            <Input
              id="gw"
              inputMode="numeric"
              placeholder="1"
              value={gameWeek}
              onChange={(e) => setGameWeek(e.target.value.replace(/\D/g, "").slice(0, 3))}
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full">
              Add
            </Button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-border/50 pt-4">
          <div className="space-y-1">
            <Label htmlFor="nc">Add another competition</Label>
            <Input
              id="nc"
              placeholder="e.g. Yorkshire League"
              value={newCompetition}
              onChange={(e) => setNewCompetition(e.target.value)}
            />
          </div>
          <Button type="button" variant="secondary" onClick={addCompetition}>
            Add competition
          </Button>
        </div>
      </Card>

            </CollapsibleContent>
          </Collapsible>

          {visibleFixtures.length === 0 && (
            <Card className="p-8 text-center text-sm text-muted-foreground">No matching fixtures.</Card>
          )}

        {visibleFixtures.map((f) => (
          <ResultRow
            key={f.id}
            fixture={f}
            competitions={competitions.map((c) => c.name)}
            onSaved={(gw) => {
              fireReminders(gw === undefined ? f.game_week : gw);
              queryClient.invalidateQueries({ queryKey: ["fixtures"] });
              queryClient.invalidateQueries({ queryKey: ["league-table"] });
              queryClient.invalidateQueries({ queryKey: ["game-week-table"] });
              queryClient.invalidateQueries({ queryKey: ["my-predictions"] });
              queryClient.invalidateQueries({ queryKey: ["history"] });
            }}
          />
        ))}
        </TabsContent>

        <TabsContent value="tools" className="space-y-6">
        <section className="mt-4 grid gap-3 sm:grid-cols-2">
        <Link
          to="/admin/upload"
          className="rounded-xl border border-primary/40 bg-primary/10 p-4 transition-colors hover:bg-primary/20"
        >
          <span className="flex items-center gap-2 text-xl font-bold">
            <Upload className="h-5 w-5" />
            Import fixtures from CSV
          </span>
          <span className="mt-1 block text-sm text-muted-foreground">
            Choose a CSV file, check the preview, then add the matches.
          </span>
        </Link>
        <Link
          to="/admin/select-fixtures"
          className="rounded-xl border border-primary/40 bg-primary/10 p-4 transition-colors hover:bg-primary/20"
        >
          <span className="flex items-center gap-2 text-xl font-bold">
            <ListChecks className="h-5 w-5" />
            Import weekend & select 10
          </span>
          <span className="mt-1 block text-sm text-muted-foreground">
            Review Saturday and Sunday matches, then choose the next game week.
          </span>
        </Link>
      </section>

          <PushMessageCard />
        <PredictionOverrides
        fixtures={fixtures.map((f) => ({
          id: f.id,
          label: `${f.home_team} vs ${f.away_team}${f.game_week !== null ? ` · GW ${f.game_week}` : ""}`,
        }))}
      />

          <ExportHistoryCard />

          <div className="pt-6"><ClearFixturesCard /></div>
        </TabsContent>

        <TabsContent value="players">
        <ReminderSettingsSection
        gameWeeks={[...new Set(fixtures.map((f) => f.game_week).filter((g): g is number => g !== null))].sort(
          (a, b) => a - b,
        )}
      />

      <PlayersSection />

      <FeedbackSection />


        </TabsContent>
      </Tabs>
    </AppShell>
  );
}

function ReminderSettingsSection({ gameWeeks }: { gameWeeks: number[] }) {
  const queryClient = useQueryClient();
  const readSettings = useServerFn(getReminderSettings);
  const writeSettings = useServerFn(setReminderSettings);
  const sendNow = useServerFn(sendMatchReminders);
  const [week, setWeek] = useState<string>(gameWeeks.length ? String(gameWeeks[gameWeeks.length - 1]) : "");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ["reminder-settings"],
    queryFn: () => readSettings(),
  });

  async function toggle(enabled: boolean) {
    try {
      await writeSettings({ data: { enabled } });
      queryClient.invalidateQueries({ queryKey: ["reminder-settings"] });
      toast.success(enabled ? "WhatsApp reminders on" : "WhatsApp reminders off");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save setting");
    }
  }

  async function send() {
    setBusy(true);
    try {
      const res = await sendNow({ data: { gameWeek: week ? Number(week) : null } });
      setStatus(
        res.status === "sent"
          ? `Sent ${res.count} match${res.count === 1 ? "" : "es"}`
          : `${res.status === "skipped" ? "Skipped" : "Failed"}: ${res.reason ?? "unknown reason"}`,
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 space-y-3 first:mt-0">
      <h2 className="text-2xl text-muted-foreground">Settings</h2>
      <Card className="space-y-4 p-4">
        <div className="flex items-center gap-3">
          <Switch
            id="wa-reminders"
            checked={!!settings?.enabled}
            onCheckedChange={(v) => toggle(v)}
          />
          <Label htmlFor="wa-reminders" className="text-base">
            Enable WhatsApp Group Reminders
          </Label>
        </div>
        <p className="text-xs text-muted-foreground">
          {settings && !settings.webhookConfigured
            ? "No webhook address saved yet — messages will be skipped until one is added."
            : "Match lists are sent automatically when fixtures change, and whenever you press Send now."}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="wa-week">Game week</Label>
            <Select value={week} onValueChange={setWeek}>
              <SelectTrigger id="wa-week" className="w-40">
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                {gameWeeks.map((g) => (
                  <SelectItem key={g} value={String(g)}>
                    Game week {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={send} disabled={busy}>
            {busy ? "Sending…" : "Send now"}
          </Button>
        </div>
        {status && <p className="text-xs text-muted-foreground">{status}</p>}
      </Card>
    </section>
  );
}

function PlayersSection() {
  const queryClient = useQueryClient();
  const { data: me } = useCurrentUser();
  const removePlayer = useServerFn(deletePlayer);
  const [busy, setBusy] = useState<string | null>(null);

  const { data: players = [] } = useQuery({
    queryKey: ["players"],
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc("player_directory")
        .select("id, display_name")
        .order("display_name", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  async function remove(id: string, name: string) {
    if (!confirm(`Remove ${name}? Their predictions and messages will be deleted.`)) return;
    setBusy(id);
    try {
      await removePlayer({ data: { userId: id } });
      toast.success("Player removed");
      queryClient.invalidateQueries({ queryKey: ["players"] });
      queryClient.invalidateQueries({ queryKey: ["league-table"] });
      queryClient.invalidateQueries({ queryKey: ["game-week-table"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove player");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-6 space-y-3 first:mt-0">
      <h2 className="text-2xl text-muted-foreground">Players</h2>
      {players.map((p) => (
        <Card key={p.id} className="flex items-center gap-3 p-4">
          <span className="min-w-0 flex-1 truncate font-semibold">{p.display_name}</span>
          {p.id === me?.id ? (
            <span className="text-xs text-muted-foreground">You</span>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy === p.id}
              onClick={() => remove(p.id, p.display_name)}
            >
              Remove
            </Button>
          )}
        </Card>
      ))}
    </section>
  );
}

function ResultRow({
  fixture,
  competitions,
  onSaved,
}: {
  fixture: {
    id: string;
    home_team: string;
    away_team: string;
    kickoff: string;
    home_score: number | null;
    away_score: number | null;
    game_week: number | null;
    competition: string | null;
  };
  competitions: string[];
  onSaved: (gameWeek?: number | null) => void;
}) {
  const [h, setH] = useState(fixture.home_score !== null ? String(fixture.home_score) : "");
  const [a, setA] = useState(fixture.away_score !== null ? String(fixture.away_score) : "");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  const started = new Date(fixture.kickoff).getTime() <= Date.now();

  const [eHome, setEHome] = useState(fixture.home_team);
  const [eAway, setEAway] = useState(fixture.away_team);
  const [eKick, setEKick] = useState(toLocalInput(fixture.kickoff));
  const [eGw, setEGw] = useState(fixture.game_week !== null ? String(fixture.game_week) : "");
  const [eComp, setEComp] = useState(fixture.competition ?? "");

  async function save() {
    setSaving(true);
    const { error } = await supabase
      .from("fixtures")
      .update({ home_score: Number(h), away_score: Number(a) })
      .eq("id", fixture.id);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Result saved");
    onSaved();
  }

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase
      .from("fixtures")
      .update({
        home_team: eHome.trim(),
        away_team: eAway.trim(),
        kickoff: new Date(eKick).toISOString(),
        game_week: eGw ? Number(eGw) : null,
        competition: eComp || null,
      })
      .eq("id", fixture.id);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Fixture updated");
    setEditing(false);
    onSaved(eGw ? Number(eGw) : null);
  }

  async function remove() {
    const { error } = await supabase.from("fixtures").delete().eq("id", fixture.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Fixture deleted");
    onSaved();
  }

  if (editing) {
    return (
      <Card className="p-4">
        {started && (
          <p className="mb-3 rounded-md border border-accent/50 bg-accent/10 p-2 text-xs font-semibold text-accent-foreground">
            This match has already started — changes affect points and standings.
          </p>
        )}
        <form onSubmit={saveDetails} className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor={`eh-${fixture.id}`}>Home team</Label>
            <Input id={`eh-${fixture.id}`} required value={eHome} onChange={(e) => setEHome(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`ea-${fixture.id}`}>Away team</Label>
            <Input id={`ea-${fixture.id}`} required value={eAway} onChange={(e) => setEAway(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`ek-${fixture.id}`}>Kick-off</Label>
            <Input
              id={`ek-${fixture.id}`}
              type="datetime-local"
              required
              value={eKick}
              onChange={(e) => setEKick(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>League / cup</Label>
            <Select value={eComp} onValueChange={setEComp}>
              <SelectTrigger>
                <SelectValue placeholder="Select competition" />
              </SelectTrigger>
              <SelectContent>
                {competitions.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`eg-${fixture.id}`}>Game week</Label>
            <Input
              id={`eg-${fixture.id}`}
              inputMode="numeric"
              value={eGw}
              onChange={(e) => setEGw(e.target.value.replace(/\D/g, "").slice(0, 3))}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" disabled={saving} className="flex-1">
              Save
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setEHome(fixture.home_team);
                setEAway(fixture.away_team);
                setEKick(toLocalInput(fixture.kickoff));
                setEGw(fixture.game_week !== null ? String(fixture.game_week) : "");
                setEComp(fixture.competition ?? "");
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 lg:flex-1">
          <div className="truncate font-semibold">
            {fixture.home_team} vs {fixture.away_team}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {fixture.competition && <span>{fixture.competition}</span>}
            {fixture.game_week !== null && (
              <span className="rounded-full border border-border/60 px-2 py-0.5">
                GW {fixture.game_week}
              </span>
            )}
            <span>
              {new Date(fixture.kickoff).toLocaleString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
            {fixture.home_score !== null ? (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 font-semibold text-primary">FT</span>
            ) : started ? (
              <span className="rounded-full bg-accent/20 px-2 py-0.5 font-semibold">Awaiting result</span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="space-y-1">
              
              <Input
                id={`sh-${fixture.id}`}
                className="h-10 w-14 text-center text-lg font-semibold"
                inputMode="numeric"
                value={h}
                onChange={(e) => setH(e.target.value.replace(/\D/g, "").slice(0, 2))}
                aria-label="Home goals"
              />
            </div>
            <span className="text-muted-foreground">–</span>
            <div className="space-y-1">
              
              <Input
                id={`sa-${fixture.id}`}
                className="h-10 w-14 text-center text-lg font-semibold"
                inputMode="numeric"
                value={a}
                onChange={(e) => setA(e.target.value.replace(/\D/g, "").slice(0, 2))}
                aria-label="Away goals"
              />
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Button size="sm" onClick={save} disabled={saving || h === "" || a === ""}>
              Save
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => {
                if (confirm(`Delete ${fixture.home_team} vs ${fixture.away_team}?`)) remove();
              }}
            >
              Delete
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function PredictionOverrides({ fixtures }: { fixtures: { id: string; label: string }[] }) {
  const queryClient = useQueryClient();
  const [fixtureId, setFixtureId] = useState("");
  const loadPredictions = useServerFn(listFixturePredictions);
  const saveOverride = useServerFn(overridePrediction);

  const { data: rows = [], isFetching } = useQuery({
    queryKey: ["fixture-predictions", fixtureId],
    enabled: !!fixtureId,
    queryFn: () => loadPredictions({ data: { fixtureId } }),
  });

  return (
    <section className="mt-6 space-y-3 first:mt-0">
      <h2 className="text-2xl text-muted-foreground">Override predictions</h2>
      <Card className="p-4">
        <div className="space-y-1">
          <Label>Fixture</Label>
          <Select value={fixtureId} onValueChange={setFixtureId}>
            <SelectTrigger>
              <SelectValue placeholder="Select a fixture" />
            </SelectTrigger>
            <SelectContent>
              {fixtures.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {fixtureId && isFetching && (
          <p className="mt-4 text-sm text-muted-foreground">Loading predictions…</p>
        )}

        {fixtureId && !isFetching && (
          <div className="mt-4 space-y-2">
            {rows.map((r) => (
              <OverrideRow
                key={r.userId}
                row={r}
                onSave={async (h, a) => {
                  await saveOverride({
                    data: { fixtureId, userId: r.userId, homeScore: h, awayScore: a },
                  });
                  toast.success(`Updated ${r.displayName}`);
                  queryClient.invalidateQueries({ queryKey: ["fixture-predictions", fixtureId] });
                  queryClient.invalidateQueries({ queryKey: ["my-predictions"] });
                  queryClient.invalidateQueries({ queryKey: ["league-table"] });
                  queryClient.invalidateQueries({ queryKey: ["game-week-table"] });
                }}
              />
            ))}
          </div>
        )}
      </Card>
    </section>
  );
}

function OverrideRow({
  row,
  onSave,
}: {
  row: { userId: string; displayName: string | null; homeScore: number | null; awayScore: number | null };
  onSave: (home: number, away: number) => Promise<void>;
}) {
  const [h, setH] = useState(row.homeScore !== null ? String(row.homeScore) : "");
  const [a, setA] = useState(row.awayScore !== null ? String(row.awayScore) : "");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await onSave(Number(h), Number(a));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-border/50 p-3">
      <span className="min-w-0 flex-1 truncate font-semibold">{row.displayName}</span>
      <Input
        className="w-14 text-center"
        inputMode="numeric"
        value={h}
        onChange={(e) => setH(e.target.value.replace(/\D/g, "").slice(0, 2))}
        aria-label="Home goals"
      />
      <Input
        className="w-14 text-center"
        inputMode="numeric"
        value={a}
        onChange={(e) => setA(e.target.value.replace(/\D/g, "").slice(0, 2))}
        aria-label="Away goals"
      />
      <Button size="sm" onClick={save} disabled={saving || h === "" || a === ""}>
        Save
      </Button>
    </div>
  );
}

function FeedbackSection() {
  const { data: items = [] } = useQuery({
    queryKey: ["feedback"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("feedback")
        .select("id, message, contact_email, created_at, user_id")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <section className="mt-10">
      <h2 className="text-2xl text-muted-foreground">Player suggestions</h2>
      {items.length === 0 ? (
        <Card className="mt-3 p-4 text-sm text-muted-foreground">No suggestions yet.</Card>
      ) : (
        <div className="mt-3 space-y-3">
          {items.map((f) => (
            <Card key={f.id} className="p-4">
              <div className="text-xs text-muted-foreground">
                {new Date(f.created_at).toLocaleString()}
                {f.contact_email && <> · {f.contact_email}</>}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{f.message}</p>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
