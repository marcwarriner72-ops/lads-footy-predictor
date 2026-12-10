export const REQUIRED_FIXTURES = 10;

export function fixtureIdentity(row: { home_team: string; away_team: string; kickoff: string }): string {
  const team = (name: string) => name.toLowerCase().replace(/\b(fc|afc|hotspur|city|united)\b/g, "").replace(/[^a-z0-9]/g, "");
  return `${team(row.home_team)}|${team(row.away_team)}|${row.kickoff.slice(0, 10)}`;
}

export function toggleFixtureId(ids: string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((value) => value !== id);
  return ids.length < REQUIRED_FIXTURES ? [...ids, id] : ids;
}

export function validateSelection(ids: string[]): string[] {
  if (ids.length !== REQUIRED_FIXTURES || new Set(ids).size !== REQUIRED_FIXTURES) {
    throw new Error("Select exactly 10 different fixtures");
  }
  return [...ids];
}

export function activeUpcoming<T extends { is_active?: boolean; kickoff: string; game_week?: number | null }>(fixtures: T[], now: number): T[] {
  const future = fixtures.filter((fixture) => Date.parse(fixture.kickoff) > now);
  const active = future.filter((fixture) => fixture.is_active === true);
  if (active.length > 0) return active;
  // Fallback: nothing flagged active → show the latest assigned game week so picks never vanish.
  const weeks = future.map((f) => f.game_week).filter((w): w is number => typeof w === "number");
  if (weeks.length === 0) return [];
  const latest = Math.max(...weeks);
  return future.filter((f) => f.game_week === latest);
}

export function nextWeekend(now = new Date()): { saturday: string; sunday: string } {
  const local = now.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const day = new Date(`${local}T12:00:00Z`);
  const weekday = day.getUTCDay();
  day.setUTCDate(day.getUTCDate() + (weekday === 0 ? -1 : (6 - weekday + 7) % 7));
  const saturday = day.toISOString().slice(0, 10);
  day.setUTCDate(day.getUTCDate() + 1);
  return { saturday, sunday: day.toISOString().slice(0, 10) };
}
export type MatchWindowKind = "weekend" | "midweek";
/** Weekend = Friday–Monday; midweek = Tuesday–Thursday (UK dates). Snaps the given date to its window start, or the next one. */
export function matchWindow(kind: MatchWindowKind, from = new Date()): { start: string; days: string[] } {
  const local = from.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const day = new Date(`${local}T12:00:00Z`);
  const startDay = kind === "weekend" ? 5 : 2;
  const length = kind === "weekend" ? 4 : 3;
  const offset = (day.getUTCDay() - startDay + 7) % 7;
  day.setUTCDate(day.getUTCDate() + (offset < length ? -offset : 7 - offset));
  const days: string[] = [];
  for (let i = 0; i < length; i++) { days.push(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() + 1); }
  return { start: days[0]!, days };
}

export const CUP_COMPETITIONS = [
  { name: "Champions League", code: "uefa.champions" },
  { name: "Europa League", code: "uefa.europa" },
  { name: "Conference League", code: "uefa.europa.conf" },
  { name: "FA Cup", code: "eng.fa" },
  { name: "League Cup", code: "eng.league_cup" },
] as const;
