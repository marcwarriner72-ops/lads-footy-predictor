import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CUP_COMPETITIONS, fixtureIdentity, matchWindow } from "./fixture-selection";

const leagues = [
  { name: "Premier League", tier: 1, code: "eng.1" },
  { name: "Championship", tier: 2, code: "eng.2" },
  { name: "League One", tier: 3, code: "eng.3" },
  { name: "League Two", tier: 4, code: "eng.4" },
  { name: "National League", tier: 5, code: "eng.5" },
] as Array<{ name: string; tier: number | null; code: string }>;

export const importWeekendFixtures = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), kind: z.enum(["weekend", "midweek"]), cups: z.array(z.string()).max(10).default([]) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: role, error: roleError } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    if (roleError || !role) throw new Error("Admin access required");
    const start = new Date(`${data.start}T12:00:00Z`);
    if (Number.isNaN(start.getTime())) throw new Error("Choose a date");
    const win = matchWindow(data.kind, start);
    const first = win.days[0]!, last = win.days[win.days.length - 1]!;
    const feeds = [...leagues, ...CUP_COMPETITIONS.filter(c => data.cups.includes(c.code)).map(c => ({ name: c.name, tier: null, code: c.code }))];
    type Row = { home_team: string; away_team: string; kickoff: string; competition: string; tier: string; game_week: null; is_active: false };
    const rows: Row[] = [];
    const coverage = await Promise.all(feeds.map(async (league) => {
      try {
        const token = process.env["FOOTBALL_DATA_TOKEN"];
        if (token && league.tier !== null && league.tier <= 2) {
          const code = league.tier === 1 ? "PL" : "ELC";
          const response = await fetch(`https://api.football-data.org/v4/competitions/${code}/matches?dateFrom=${first}&dateTo=${last}`, { headers: { "X-Auth-Token": token }, signal: AbortSignal.timeout(20000) });
          if (response.ok) {
            const payload = await response.json() as { matches?: Array<{ utcDate?: string; status?: string; homeTeam?: { name?: string }; awayTeam?: { name?: string } }> };
            let count = 0;
            for (const match of payload.matches ?? []) {
              if (!match.utcDate || !match.homeTeam?.name || !match.awayTeam?.name || Date.parse(match.utcDate) <= Date.now() || !["SCHEDULED", "TIMED"].includes(match.status ?? "")) continue;
              const day = new Date(match.utcDate).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
              if (!win.days.includes(day)) continue;
              rows.push({ home_team: match.homeTeam.name, away_team: match.awayTeam.name, kickoff: new Date(match.utcDate).toISOString(), competition: league.name, tier: league.tier === null ? "Cup" : String(league.tier), game_week: null, is_active: false });
              count++;
            }
            return { name: league.name, tier: league.tier, count, status: count ? "Available" : "No upcoming matches returned" };
          }
        }
        // ESPN rejects date ranges, so request each day in the window separately.
        type EspnEvent = { id?: string; date?: string; status?: { type?: { name?: string } }; competitions?: Array<{ competitors?: Array<{ homeAway?: string; team?: { displayName?: string } }> }> };
        const responses = await Promise.all(win.days.map(async (d) => {
          const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${league.code}/scoreboard?dates=${d.replaceAll("-", "")}&limit=1000`, { headers: { "User-Agent": "Mozilla/5.0 (TheLadsPredictor)", Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
          if (!response.ok) return null;
          return ((await response.json()) as { events?: EspnEvent[] }).events ?? [];
        }));
        if (responses.every(r => r === null)) return { name: league.name, tier: league.tier, count: 0, status: "Feed unavailable" };
        const seenIds = new Set<string>();
        const events = responses.flatMap(r => r ?? []).filter(e => !e.id || (seenIds.has(e.id) ? false : (seenIds.add(e.id), true)));
        let count = 0;
        for (const event of events) {
          const competitors = event.competitions?.[0]?.competitors ?? [];
          const home = competitors.find(team => team.homeAway === "home")?.team?.displayName;
          const away = competitors.find(team => team.homeAway === "away")?.team?.displayName;
          if (!home || !away || !event.date || !Number.isFinite(Date.parse(event.date))) continue;
          const day = new Date(event.date).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
          if (!win.days.includes(day) || Date.parse(event.date) <= Date.now() || /POSTPONED|CANCELED|CANCELLED/i.test(event.status?.type?.name ?? "")) continue;
          rows.push({ home_team: home, away_team: away, kickoff: new Date(event.date).toISOString(), competition: league.name, tier: league.tier === null ? "Cup" : String(league.tier), game_week: null, is_active: false });
          count++;
        }
        return { name: league.name, tier: league.tier, count, status: count ? "Available" : "No upcoming matches returned" };
      } catch {
        return { name: league.name, tier: league.tier, count: 0, status: "Feed unavailable" };
      }
    }));
    for (const name of ["National League North", "National League South"]) coverage.push({ name, tier: 6, count: 0, status: "CSV required — no verified automatic feed" });
    for (const name of ["Northern Premier", "Isthmian Premier", "Southern Premier Central", "Southern Premier South"]) coverage.push({ name, tier: 7, count: 0, status: "CSV required — no verified automatic feed" });
    const { data: existing, error } = await context.supabase.from("fixtures").select("id,home_team,away_team,kickoff,game_week,is_active,tier").gte("kickoff", new Date(Date.parse(`${first}T00:00:00Z`) - 3600000).toISOString()).lt("kickoff", new Date(Date.parse(`${last}T00:00:00Z`) + 86400000).toISOString()).order("game_week", { ascending: false, nullsFirst: false });
    if (error) throw new Error("Could not check existing fixtures");
    const key = fixtureIdentity;
    const keep = new Map<string, NonNullable<typeof existing>[number]>();
    for (const row of existing ?? []) {
      const original = keep.get(key(row));
      if (!original) { keep.set(key(row), row); continue; }
      if (row.game_week === null && !row.is_active) {
        const { data: picks, error: picksError } = await context.supabase.from("predictions").select("id").eq("fixture_id", row.id).limit(1);
        if (!picksError && !picks?.length) {
          const result = await context.supabase.from("fixtures").delete().eq("id", row.id).is("game_week", null).eq("is_active", false);
          if (result.error) throw new Error("Could not remove an unselected duplicate");
        }
      }
    }
    for (const row of rows) {
      const original = keep.get(key(row));
      if (original && !original.tier) {
        const result = await context.supabase.from("fixtures").update({ tier: row.tier }).eq("id", original.id);
        if (result.error) throw new Error("Could not label existing fixture tiers");
      }
    }
    const seen = new Set(keep.keys());
    const fresh = rows.filter(row => { const id = key(row); if (seen.has(id)) return false; seen.add(id); return true; });
    if (fresh.length) {
      const result = await context.supabase.from("fixtures").insert(fresh);
      if (result.error) throw new Error("Could not save imported fixtures");
    }
    return { added: fresh.length, found: rows.length, coverage, start: first, days: win.days, kind: data.kind };
  });