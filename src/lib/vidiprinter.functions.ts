import { createServerFn } from "@tanstack/react-start";
import { matchLines, type EspnEvent, type FeedGroup, type FeedLine } from "./vidiprinter";

const FEEDS: Array<{ code: string; name: string; group: FeedGroup }> = [
  { code: "eng.1", name: "Premier League", group: "domestic" },
  { code: "eng.2", name: "Championship", group: "domestic" },
  { code: "eng.3", name: "League One", group: "domestic" },
  { code: "eng.4", name: "League Two", group: "domestic" },
  { code: "uefa.nations", name: "Nations League", group: "international" },
  { code: "fifa.worldq.uefa", name: "World Cup Qualifier", group: "international" },
  { code: "uefa.euroq", name: "Euro Qualifier", group: "international" },
  { code: "fifa.world", name: "World Cup", group: "international" },
  { code: "fifa.friendly", name: "International Friendly", group: "international" },
];

export type VidiprinterFeed = { lines: FeedLine[]; live: number; day: string | null; fetchedAt: string };

const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/London" }).replaceAll("-", "");

export const getVidiprinterFeed = createServerFn({ method: "GET" }).handler(async (): Promise<VidiprinterFeed> => {
  const cache = globalThis as unknown as { __vidi?: { at: number; value: VidiprinterFeed } };
  if (cache.__vidi && Date.now() - cache.__vidi.at < 60_000) return cache.__vidi.value;
  const today = new Date();
  // One request per competition: the default scoreboard is the current or most recent matchday.
  const results = await Promise.all(FEEDS.map(async (feed) => {
    try {
      const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${feed.code}/scoreboard`, {
        headers: { "User-Agent": "Mozilla/5.0 (TheLadsPredictor)", Accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { events?: EspnEvent[] };
      return (json.events ?? []).map((e) => ({ e, feed }));
    } catch {
      return [];
    }
  }));
  const weekAgo = today.getTime() - 7 * 86_400_000;
  const todays = results.flat().filter(({ e }) => e.date && Date.parse(e.date) >= weekAgo && e.status?.type?.state && e.status.type.state !== "pre");
  const day = todays.map(({ e }) => ymd(new Date(e.date!))).sort().at(-1) ?? null;
  const lines = todays.flatMap(({ e, feed }) => matchLines(e, feed.name, feed.group)).sort((x, y) => x.at - y.at);
  const value: VidiprinterFeed = {
    lines,
    live: todays.filter(({ e }) => e.status?.type?.state === "in").length,
    day,
    fetchedAt: new Date().toISOString(),
  };
  cache.__vidi = { at: Date.now(), value };
  return value;
});
