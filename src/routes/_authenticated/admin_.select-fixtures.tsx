import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useIsAdmin } from "@/hooks/useSession";
import { cn } from "@/lib/utils";
import { CUP_COMPETITIONS, matchWindow, type MatchWindowKind, REQUIRED_FIXTURES, toggleFixtureId, validateSelection } from "@/lib/fixture-selection";
import { activateFixtures } from "@/lib/fixture-activation.functions";
import { importWeekendFixtures } from "@/lib/weekend-fixtures.functions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/admin_/select-fixtures")({
  head: () => ({ meta: [
    { title: "Weekend fixture selection — Guinness Drinkers Footy Predictor" },
    { name: "description", content: "Import weekend football fixtures and select exactly ten active prediction matches." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Weekend fixture selection — Guinness Drinkers Footy Predictor" },
    { property: "og:description", content: "Review weekend fixtures across English football and select the next game week." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SelectFixturesPage,
});
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const tierNum = (value: string | null) => value?.match(/\d+/)?.[0] ?? null;

function SelectFixturesPage() {
  const isAdmin = useIsAdmin();
  const qc = useQueryClient();
  const activateFn = useServerFn(activateFixtures);
  const importFn = useServerFn(importWeekendFixtures);
  const [kind, setKind] = useState<MatchWindowKind>("weekend");
  const [startDate, setStartDate] = useState(() => matchWindow("weekend").start);
  const [cups, setCups] = useState<string[]>(CUP_COMPETITIONS.map(c => c.code));
  const [scope, setScope] = useState("weekend");
  const [date, setDate] = useState("");
  const [tier, setTier] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedFixtureIds, setSelectedFixtureIds] = useState<string[]>([]);
  const [gw, setGw] = useState("");
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState<Awaited<ReturnType<typeof importWeekendFixtures>> | null>(null);
  const { data: fixtures = [], isLoading, error } = useQuery({
    queryKey: ["fixtures", "select"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("fixtures").select("id,home_team,away_team,kickoff,game_week,tier,competition,is_active").order("kickoff", { ascending: true }).limit(10000);
      if (error) throw error;
      return data;
    },
  });
  if (!isAdmin) return <AppShell><p className="py-10 text-center font-semibold">Admins only.</p></AppShell>;
  const win = matchWindow(kind, new Date(`${startDate}T12:00:00Z`));
  const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const maxGw = Math.max(0, ...fixtures.map(f => f.game_week ?? 0));
  const visible = fixtures.filter(f => {
    const day = dayKey(f.kickoff);
    return (scope === "all" || win.days.includes(day)) && (!date || day === date) && (tier === "all" || tierNum(f.tier) === tier) && `${f.home_team} ${f.away_team} ${f.competition ?? ""}`.toLowerCase().includes(search.toLowerCase());
  });
  const selected = fixtures.filter(f => selectedFixtureIds.includes(f.id));
  async function importMatches() {
    setImporting(true);
    try {
      const result = await importFn({ data: { start: win.start, kind, cups } });
      setReport(result); setScope("weekend"); setDate(""); setTier("all"); setSearch("");
      await qc.invalidateQueries({ queryKey: ["fixtures"] });
      if (result.added) toast.success(`${result.added} ${kind} fixtures imported`);
      else toast.info(result.found ? "These matches are already imported" : "The feed returned no matches. Existing fixtures remain available below.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Import failed"); }
    finally { setImporting(false); }
  }
  async function activate() {
    setBusy(true);
    try {
      const ids = validateSelection(selectedFixtureIds);
      const result = await activateFn({ data: { ids, week: Number(gw || maxGw + 1) } });
      toast.success(`Game Week ${result.week}: ${result.count} active matches`);
      setSelectedFixtureIds([]);
      await qc.invalidateQueries({ queryKey: ["fixtures"] });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not activate matches"); }
    finally { setBusy(false); }
  }
  return <AppShell>
    <div className="space-y-6 pb-56">
      <header><h1 className="text-3xl font-bold">Next game week</h1><p className="mt-1 text-sm text-muted-foreground">{kind === "weekend" ? "Weekend" : "Midweek"}: {fmtDay(win.days[0]!)} – {fmtDay(win.days[win.days.length - 1]!)}</p></header>
      <section className="space-y-3 border-b border-border pb-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-sm font-semibold">Period<Select value={kind} onValueChange={v => { const k = v as MatchWindowKind; setKind(k); setStartDate(matchWindow(k, new Date(`${startDate}T12:00:00Z`)).start); setReport(null); }}><SelectTrigger className="w-44" aria-label="Period"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="weekend">Weekend (Fri–Mon)</SelectItem><SelectItem value="midweek">Midweek (Tue–Thu)</SelectItem></SelectContent></Select></label>
          <label className="space-y-1 text-sm font-semibold">Week of<Input type="date" aria-label="Week of" value={startDate} onChange={e => { if (e.target.value) setStartDate(matchWindow(kind, new Date(`${e.target.value}T12:00:00Z`)).start); setReport(null); }} className="w-44" /></label>
          <Button onClick={importMatches} disabled={importing}><Download className="size-4" />{importing ? "Importing…" : `Import ${kind} fixtures`}</Button>
          <Button variant="outline" asChild><Link to="/admin/upload"><Upload className="size-4" />Import CSV</Link></Button>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm"><span className="font-semibold">Also search:</span>{CUP_COMPETITIONS.map(c => <label key={c.code} className="flex items-center gap-2"><Checkbox checked={cups.includes(c.code)} onCheckedChange={() => { setCups(list => list.includes(c.code) ? list.filter(x => x !== c.code) : [...list, c.code]); setReport(null); }} aria-label={c.name} />{c.name}</label>)}</div>
        <p className="text-sm text-muted-foreground">Automatic feed: tiers 1–5 when available. Regional tiers 6–7 require CSV; all imported matches appear together below.</p>
        {report && <div className="space-y-2"><p className="font-semibold">{report.added} added · {report.found} found in feed</p><ul className="grid gap-1 text-xs sm:grid-cols-2">{report.coverage.map(item => <li key={item.name} className="flex justify-between gap-2 border-b border-border py-1"><span>{item.tier === null ? "Cup" : `Tier ${item.tier}`} · {item.name}</span><span className="text-muted-foreground">{item.count || item.status}</span></li>)}</ul></div>}
      </section>
      <section className="flex flex-wrap items-end gap-3">
        <Select value={scope} onValueChange={setScope}><SelectTrigger className="w-44" aria-label="Fixture range"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="weekend">{kind === "weekend" ? "This weekend" : "This midweek"}</SelectItem><SelectItem value="all">All fixtures</SelectItem></SelectContent></Select>
        <Select value={tier} onValueChange={setTier}><SelectTrigger className="w-36" aria-label="Tier filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All tiers</SelectItem>{[1,2,3,4,5,6,7].map(t => <SelectItem key={t} value={String(t)}>Tier {t}</SelectItem>)}</SelectContent></Select>
        <Input type="date" aria-label="Date filter" value={date} onChange={e => setDate(e.target.value)} className="w-44" />
        <Input aria-label="Search teams" placeholder="Team or league" value={search} onChange={e => setSearch(e.target.value)} className="w-full sm:w-56" />
      </section>
      <p className="text-sm font-semibold">{visible.length} fixtures · {fixtures.filter(f => f.is_active).length} currently active</p>
      {isLoading && <p>Loading fixtures…</p>}
      {error && <p className="text-destructive">Could not load fixtures. Please refresh.</p>}
      <div className="divide-y divide-border border-y border-border">
        {!isLoading && !visible.length && <p className="py-8 text-center text-muted-foreground">No fixtures match these filters.</p>}
        {visible.map(f => {
          const checked = selectedFixtureIds.includes(f.id);
          const started = Date.parse(f.kickoff) <= Date.now();
          return <label key={f.id} className={cn("flex items-center gap-3 px-2 py-4", checked && "bg-primary/10", started ? "opacity-50" : "cursor-pointer")}>
            <Checkbox aria-label={`${f.home_team} vs ${f.away_team}`} checked={checked} disabled={busy || started || (!checked && selectedFixtureIds.length === REQUIRED_FIXTURES)} onCheckedChange={() => setSelectedFixtureIds(ids => toggleFixtureId(ids, f.id))} />
            <div className="min-w-0 flex-1"><p className="font-bold">{f.home_team} vs {f.away_team}</p><p className="text-xs text-muted-foreground">{new Date(f.kickoff).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })} · {f.tier ? (tierNum(f.tier) ? `Tier ${tierNum(f.tier)}` : f.tier) : "Tier not supplied"}{f.competition && ` · ${f.competition}`}{f.game_week !== null && ` · GW ${f.game_week}`}{f.is_active && " · Active"}{started && " · Closed"}</p></div>
          </label>;
        })}
      </div>
      {!!selected.length && <section><h2 className="mb-2 text-xl font-bold">Your selected matches</h2><ul className="grid gap-2 text-sm sm:grid-cols-2">{selected.map(f => <li key={f.id} className="flex items-center justify-between gap-2"><span>{f.home_team} vs {f.away_team}</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => setSelectedFixtureIds(ids => ids.filter(id => id !== f.id))}>Remove</Button></li>)}</ul></section>}
    </div>
    <div className="fixed inset-x-0 bottom-24 z-40 flex justify-center px-3"><div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 shadow-lg">
      <span className="font-extrabold tabular-nums">{selectedFixtureIds.length} / 10 Selected</span>
      <label className="flex items-center gap-2 text-sm">Game week<Input type="number" min={1} value={gw} placeholder={String(maxGw + 1)} onChange={e => setGw(e.target.value)} className="h-9 w-20" aria-label="Game week number" /></label>
      <Button className="w-full" disabled={selectedFixtureIds.length !== REQUIRED_FIXTURES || busy} onClick={activate}>{busy ? "Saving…" : "Set as Active Game Week"}</Button>
    </div></div>
  </AppShell>;
}
