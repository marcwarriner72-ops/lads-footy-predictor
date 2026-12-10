export type FeedGroup = "domestic" | "international";

export type FeedLine = { id: string; at: number; group: FeedGroup; text: string };

type Competitor = { homeAway?: string; score?: string; team?: { id?: string; displayName?: string } };
type Detail = {
  type?: { text?: string };
  clock?: { value?: number; displayValue?: string };
  team?: { id?: string };
  scoringPlay?: boolean;
  redCard?: boolean;
  penaltyKick?: boolean;
  ownGoal?: boolean;
  shootout?: boolean;
  athletesInvolved?: Array<{ displayName?: string }>;
};
export type EspnEvent = {
  id?: string;
  date?: string;
  status?: { displayClock?: string; type?: { state?: string; completed?: boolean; name?: string } };
  competitions?: Array<{ competitors?: Competitor[]; details?: Detail[] }>;
};

/** Turns one match into classic vidiprinter lines: goals, red cards, half time and full time. */
export function matchLines(event: EspnEvent, competition: string, group: FeedGroup): FeedLine[] {
  const comp = event.competitions?.[0];
  const home = comp?.competitors?.find((c) => c.homeAway === "home");
  const away = comp?.competitors?.find((c) => c.homeAway === "away");
  if (!event.id || !event.date || !home?.team?.displayName || !away?.team?.displayName) return [];
  const state = event.status?.type?.state;
  if (state === "pre") return [];
  const kickoff = Date.parse(event.date);
  const H = home.team.displayName.toUpperCase();
  const A = away.team.displayName.toUpperCase();
  const comp_ = competition.toUpperCase();
  const lines: FeedLine[] = [];
  let h = 0;
  let a = 0;
  for (const [i, d] of (comp?.details ?? []).entries()) {
    if (d.shootout) continue;
    const minute = d.clock?.displayValue ?? "";
    const at = kickoff + (d.clock?.value ?? 0) * 1000 + (d.clock?.value && d.clock.value > 2700 ? 900_000 : 0);
    const who = (d.athletesInvolved?.[0]?.displayName ?? "").toUpperCase();
    const isHome = d.team?.id === home.team.id;
    if (d.scoringPlay) {
      if (isHome) h++;
      else a++;
      const tag = d.ownGoal ? " OG" : d.penaltyKick ? " PEN" : "";
      const scorer = who ? ` (${who} ${minute}${tag})` : "";
      lines.push({
        id: `${event.id}-g${i}`,
        at,
        group,
        text: `${comp_} ... ${H} ${h}${isHome ? scorer : ""} ${A} ${a}${isHome ? "" : scorer} ... GOAL GOAL GOAL`,
      });
    } else if (d.redCard) {
      lines.push({
        id: `${event.id}-r${i}`,
        at,
        group,
        text: `${comp_} ... RED CARD ... ${who || "PLAYER"} (${isHome ? H : A}) ${minute} ... ${H} ${h} ${A} ${a}`,
      });
    }
  }
  const finalH = Number(home.score ?? h);
  const finalA = Number(away.score ?? a);
  const name = event.status?.type?.name ?? "";
  if (name === "STATUS_HALFTIME") {
    lines.push({ id: `${event.id}-ht`, at: kickoff + 47 * 60_000, group, text: `HALF TIME ... ${comp_} ... ${H} ${finalH} ${A} ${finalA}` });
  }
  if (state === "post" || event.status?.type?.completed) {
    lines.push({ id: `${event.id}-ft`, at: kickoff + 110 * 60_000, group, text: `FULL TIME ... ${comp_} ... ${H} ${finalH} ${A} ${finalA}` });
  }
  return lines;
}
