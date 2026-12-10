export type CsvFixture = {
  home_team: string;
  away_team: string;
  kickoff: string; // ISO UTC
  tier: string | null;
  competition: string | null;
  game_week: number | null;
};

export type CsvResult = { rows: CsvFixture[]; errors: string[] };

function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Convert a UK (Europe/London) local date+time into a UTC ISO string. */
export function londonToUtc(y: number, m: number, d: number, hh: number, mm: number): string {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(guess));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const shown = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"));
  return new Date(guess - (shown - guess)).toISOString();
}

function parseDate(s: string): [number, number, number] | null {
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return [+m[1]!, +m[2]!, +m[3]!];
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return [+m[3]!, +m[2]!, +m[1]!];
  return null;
}

export function parseFixturesCsv(text: string): CsvResult {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const errors: string[] = [];
  if (lines.length < 2) return { rows: [], errors: ["The file has no match rows."] };
  const head = splitLine(lines[0]!).map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  const need = ["home_team", "away_team", "match_date", "kickoff_time"];
  const missing = need.filter((n) => !head.includes(n));
  if (missing.length) return { rows: [], errors: [`Missing columns: ${missing.join(", ")}`] };
  const idx = (n: string) => head.indexOf(n);
  const rows: CsvFixture[] = [];
  lines.slice(1).forEach((line, i) => {
    const c = splitLine(line);
    const get = (n: string) => (idx(n) >= 0 ? (c[idx(n)] ?? "").trim() : "");
    const rowNo = i + 2;
    const home = get("home_team"), away = get("away_team");
    const date = parseDate(get("match_date"));
    const t = get("kickoff_time").match(/^(\d{1,2}):(\d{2})/);
    if (!home || !away) { errors.push(`Row ${rowNo}: team name missing`); return; };
    if (!date) { errors.push(`Row ${rowNo}: date not understood ("${get("match_date")}")`); return; };
    if (!t) { errors.push(`Row ${rowNo}: time not understood ("${get("kickoff_time")}")`); return; };
    const gw = get("game_week");
    rows.push({
      home_team: home,
      away_team: away,
      kickoff: londonToUtc(date[0], date[1], date[2], +t[1]!, +t[2]!),
      tier: get("tier") || null,
      competition: get("league_name") || get("competition") || null,
      game_week: gw && !isNaN(+gw) ? +gw : null,
    });
  });
  return { rows, errors };
}
