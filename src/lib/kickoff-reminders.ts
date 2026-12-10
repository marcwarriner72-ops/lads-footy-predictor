export const REMINDER_TITLE = "🚨 Gameweek Lockdown!";
export const REMINDER_BODY =
  "The next match week kicks off in 1 hour. Get your predictions locked in now!";

type Row = { game_week: number | null; kickoff: string; reminder_sent: boolean };

/** Game weeks whose earliest unreminded kickoff is 45–60 minutes away. */
export function selectDueWeeks(rows: Row[], now: Date): number[] {
  const earliest = new Map<number, number>();
  for (const r of rows) {
    if (r.reminder_sent || r.game_week === null) continue;
    const t = new Date(r.kickoff).getTime();
    const prev = earliest.get(r.game_week);
    if (prev === undefined || t < prev) earliest.set(r.game_week, t);
  }
  const lo = now.getTime() + 45 * 60_000;
  const hi = now.getTime() + 60 * 60_000;
  return [...earliest.entries()].filter(([, t]) => t >= lo && t <= hi).map(([w]) => w);
}
