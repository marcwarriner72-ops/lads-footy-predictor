import { createServerFn } from "@tanstack/react-start";

export type LiveFixture = {
  id: string;
  competition: string;
  kickoff: string;
  homeTeam: string;
  awayTeam: string;
  homeCrest: string | null;
  awayCrest: string | null;
  status: string;
  homeScore: number | null;
  awayScore: number | null;
  source: "football-data" | "thesportsdb";
};

export type LiveFixturesResult = {
  fixtures: LiveFixture[];
  warnings: string[];
  fetchedAt: string;
};

const ALLOWED_COMPETITIONS = [
  "Premier League",
  "Championship",
  "League One",
  "League Two",
];

function normalizeCompetition(name: string): string | null {
  if (/premier league/i.test(name)) return "Premier League";
  if (/championship/i.test(name)) return "Championship";
  if (/league\s*one|league\s*1/i.test(name)) return "League One";
  if (/league\s*two|league\s*2/i.test(name)) return "League Two";
  return null;
}

export const getLiveFixtures = createServerFn({ method: "GET" }).handler(
  async (): Promise<LiveFixturesResult> => {
    const cache = globalThis as unknown as {
      __liveFixturesCache?: { at: number; value: LiveFixturesResult };
    };
    if (cache.__liveFixturesCache && Date.now() - cache.__liveFixturesCache.at < 60_000) {
      return cache.__liveFixturesCache.value;
    }

    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const dateFrom = iso(today);
    const dateTo = iso(new Date(today.getTime() + 6 * 86_400_000));

    const warnings: string[] = [];
    const fixtures: LiveFixture[] = [];

    // --- Source 1: football-data.org (Premier League + Championship only) ---
    const token = process.env["FOOTBALL_DATA_TOKEN"];
    if (token) {
      try {
        const [plRes, chRes] = await Promise.all([
          fetch(
            `https://api.football-data.org/v4/competitions/PL/matches?dateFrom=${dateFrom}&dateTo=${dateTo}`,
            { headers: { "X-Auth-Token": token } },
          ),
          fetch(
            `https://api.football-data.org/v4/competitions/ELC/matches?dateFrom=${dateFrom}&dateTo=${dateTo}`,
            { headers: { "X-Auth-Token": token } },
          ),
        ]);

        const payloads = [plRes, chRes];
        for (const res of payloads) {
          if (!res.ok) {
            warnings.push(`Main fixture feed unavailable (${res.status})`);
            continue;
          }
          const json = (await res.json()) as {
            matches?: Array<{
              id: number;
              utcDate: string;
              status: string;
              competition?: { name?: string };
              homeTeam?: { name?: string; shortName?: string; crest?: string };
              awayTeam?: { name?: string; shortName?: string; crest?: string };
              score?: { fullTime?: { home: number | null; away: number | null } };
            }>;
          };
          for (const m of json.matches ?? []) {
            const home = m.homeTeam?.shortName ?? m.homeTeam?.name;
            const away = m.awayTeam?.shortName ?? m.awayTeam?.name;
            const competition = normalizeCompetition(m.competition?.name ?? "");
            if (!home || !away || !competition) continue;
            fixtures.push({
              id: `fd-${m.id}`,
              competition,
              kickoff: m.utcDate,
              homeTeam: home,
              awayTeam: away,
              homeCrest: m.homeTeam?.crest ?? null,
              awayCrest: m.awayTeam?.crest ?? null,
              status: m.status,
              homeScore: m.score?.fullTime?.home ?? null,
              awayScore: m.score?.fullTime?.away ?? null,
              source: "football-data",
            });
          }
        }
      } catch {
        warnings.push("Main fixture feed unavailable");
      }
    } else {
      warnings.push("Main fixture feed is not configured");
    }

    // --- Source 2: TheSportsDB (League One + League Two only) ---
    const sdbLeagues = ["English League One", "English League Two"];
    const days = Array.from({ length: 7 }, (_, i) =>
      iso(new Date(today.getTime() + i * 86_400_000)),
    );

    try {
      const responses = await Promise.all(
        days.flatMap((day) =>
          sdbLeagues.map(async (league) => {
            const url = `https://www.thesportsdb.com/api/v1/json/3/eventsday.php?d=${day}&l=${encodeURIComponent(
              league,
            )}`;
            const r = await fetch(url);
            if (!r.ok) return null;
            return (await r.json()) as {
              events?: Array<{
                idEvent: string;
                strEvent?: string;
                strLeague?: string;
                strHomeTeam?: string;
                strAwayTeam?: string;
                dateEvent?: string;
                strTime?: string;
                strTimestamp?: string;
                intHomeScore?: string | null;
                intAwayScore?: string | null;
                strStatus?: string | null;
              }>;
            };
          }),
        ),
      );

      for (const payload of responses) {
        for (const e of payload?.events ?? []) {
          if (!e.strHomeTeam || !e.strAwayTeam) continue;
          const competition = normalizeCompetition(e.strLeague ?? "");
          if (!competition) continue;
          const ts =
            e.strTimestamp ??
            (e.dateEvent ? `${e.dateEvent}T${e.strTime ?? "15:00:00"}` : null);
          if (!ts) continue;
          const kickoff = new Date(ts.endsWith("Z") ? ts : `${ts}Z`);
          if (Number.isNaN(kickoff.getTime())) continue;
          fixtures.push({
            id: `sdb-${e.idEvent}`,
            competition,
            kickoff: kickoff.toISOString(),
            homeTeam: e.strHomeTeam,
            awayTeam: e.strAwayTeam,
            homeCrest: null,
            awayCrest: null,
            status: e.strStatus && e.strStatus !== "NS" ? e.strStatus : "SCHEDULED",
            homeScore: e.intHomeScore != null ? Number(e.intHomeScore) : null,
            awayScore: e.intAwayScore != null ? Number(e.intAwayScore) : null,
            source: "thesportsdb",
          });
        }
      }
    } catch {
      warnings.push("Secondary fixture feed unavailable");
    }

    // De-duplicate on home + away + date, football-data wins.
    const seen = new Map<string, LiveFixture>();
    for (const f of fixtures) {
      const key = `${f.homeTeam.toLowerCase().replace(/[^a-z]/g, "")}|${f.awayTeam
        .toLowerCase()
        .replace(/[^a-z]/g, "")}|${f.kickoff.slice(0, 10)}`;
      const existing = seen.get(key);
      if (!existing || (existing.source === "thesportsdb" && f.source === "football-data")) {
        seen.set(key, f);
      }
    }

    const value: LiveFixturesResult = {
      fixtures: [...seen.values()].sort((a, b) => a.kickoff.localeCompare(b.kickoff)),
      warnings,
      fetchedAt: new Date().toISOString(),
    };

    cache.__liveFixturesCache = { at: Date.now(), value };
    return value;
  },
);
