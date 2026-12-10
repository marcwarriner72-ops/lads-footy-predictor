export type ReminderMatch = {
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
  competition: string | null;
};

export type ReminderPayload = {
  event: "gameweek.fixtures";
  gameWeek: number | null;
  sentAt: string;
  matches: ReminderMatch[];
};

export type ReminderResult = {
  status: "sent" | "skipped" | "failed";
  reason?: string;
  count: number;
};

export function buildReminderPayload(
  gameWeek: number | null,
  rows: Array<{
    home_team: string;
    away_team: string;
    kickoff: string;
    competition: string | null;
  }>,
): ReminderPayload {
  return {
    event: "gameweek.fixtures",
    gameWeek,
    sentAt: new Date().toISOString(),
    matches: rows.map((r) => ({
      homeTeam: r.home_team,
      awayTeam: r.away_team,
      kickoff: r.kickoff,
      competition: r.competition,
    })),
  };
}

export async function postReminderPayload(payload: ReminderPayload): Promise<ReminderResult> {
  const url = process.env["MATCH_REMINDER_WEBHOOK_URL"];
  if (!url) {
    return { status: "skipped", reason: "No webhook address saved yet", count: payload.matches.length };
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { status: "failed", reason: `Webhook responded ${res.status}`, count: payload.matches.length };
    }
    return { status: "sent", count: payload.matches.length };
  } catch {
    return { status: "failed", reason: "Could not reach the webhook", count: payload.matches.length };
  }
}
