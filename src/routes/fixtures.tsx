import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, ArrowLeft } from "lucide-react";

import { getLiveFixtures, type LiveFixture } from "@/lib/fixtures.functions";
import { Button } from "@/components/ui/button";
import { TeamCrest } from "@/components/TeamCrest";

export const Route = createFileRoute("/fixtures")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Live Fixtures — Next 7 Days | Guinness Drinkers Footy Predictor" },
      {
        name: "description",
        content:
          "Every football fixture over the next 7 days: kick-off times, competitions and live scores across the English leagues and cups.",
      },
      { property: "og:title", content: "Live Fixtures — Next 7 Days | Guinness Drinkers Footy Predictor" },
      {
        property: "og:description",
        content:
          "Every football fixture over the next 7 days: kick-off times, competitions and live scores.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FixturesPage,
});

const LIVE_STATUSES = new Set(["IN_PLAY", "PAUSED", "LIVE"]);
const DONE_STATUSES = new Set(["FINISHED", "AWARDED", "Match Finished", "FT"]);

/** Sky Sports Football official YouTube uploads (free highlights). Live match streams can't be embedded legally. */
const SKY_SPORTS_NEWS_LIVE_URL =
  "https://www.youtube.com/embed/videoseries?list=UUZ7wY7MRDSygp63HIEfdQZA";

const FILTER_OPTIONS = ["All", "Premier League", "Championship", "League One", "League Two"];

const COMP_BADGES: Array<[RegExp, string]> = [
  [/premier league/i, "PL"],
  [/championship/i, "CH"],
  [/league one|league 1/i, "L1"],
  [/league two|league 2/i, "L2"],
];

function compBadge(name: string) {
  for (const [re, code] of COMP_BADGES) if (re.test(name)) return code;
  return name.slice(0, 3).toUpperCase();
}

function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
}

function FixtureRow({ f }: { f: LiveFixture }) {
  const live = LIVE_STATUSES.has(f.status);
  const done = DONE_STATUSES.has(f.status);
  const hasScore = (live || done) && f.homeScore != null && f.awayScore != null;

  return (
    <div className="flex items-center gap-3 border-b border-border/50 px-4 py-3 last:border-b-0">
      <div className="w-14 shrink-0 text-sm font-semibold text-muted-foreground">
        {live ? (
          <span className="text-accent">LIVE</span>
        ) : done ? (
          <span>FT</span>
        ) : (
          timeLabel(f.kickoff)
        )}
      </div>
      <span
        title={f.competition}
        className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary"
      >
        {compBadge(f.competition)}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <TeamCrest name={f.homeTeam} src={f.homeCrest} className="size-7" />
        <span className="truncate font-semibold">{f.homeTeam}</span>
        <span className="text-muted-foreground">v</span>
        <span className="truncate font-semibold">{f.awayTeam}</span>
        <TeamCrest name={f.awayTeam} src={f.awayCrest} className="size-7" />
      </div>
      {hasScore && (
        <div className="shrink-0 rounded-md bg-secondary px-2 py-1 text-sm font-bold">
          {f.homeScore} - {f.awayScore}
        </div>
      )}
      <div className="hidden w-40 shrink-0 truncate text-right text-xs text-muted-foreground sm:block">
        {f.competition}
      </div>
    </div>
  );
}

function FixturesPage() {
  const fetchFixtures = useServerFn(getLiveFixtures);
  const [competition, setCompetition] = useState<string>("All");

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["live-fixtures"],
    queryFn: () => fetchFixtures(),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const fixtures = data?.fixtures ?? [];

  const filtered = useMemo(
    () => (competition === "All" ? fixtures : fixtures.filter((f) => f.competition === competition)),
    [fixtures, competition],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, LiveFixture[]>();
    for (const f of filtered) {
      const key = f.kickoff.slice(0, 10);
      const list = map.get(key);
      if (list) list.push(f);
      else map.set(key, [f]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <Link
            to="/predict"
            className="flex items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Back
          </Link>
          <span className="ml-auto text-xs text-muted-foreground">
            {data?.fetchedAt ? `Updated ${timeLabel(data.fetchedAt)}` : ""}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh fixtures"
            onClick={() => refetch()}
          >
            <RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <h1 className="font-display text-4xl tracking-wide text-primary">Live Fixtures</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every match over the next 7 days. Reference only — this doesn&apos;t affect your
          predictions.
        </p>

        <p className="mt-5 text-xs text-muted-foreground">
          Latest free official highlights from Sky Sports Football. Full live matches are only on
          the broadcasters below.
        </p>
        <div className="mt-2 overflow-hidden glass-card rounded-xl">
          <div className="relative w-full pt-[56.25%]">
            <iframe
              className="absolute inset-0 size-full"
              src={`${SKY_SPORTS_NEWS_LIVE_URL}&autoplay=0&rel=0`}
              title="Sky Sports Football latest highlights"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <a
            href="https://skysports.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-semibold transition-colors hover:border-primary hover:bg-secondary"
          >
            Watch Sky Sports Web Player
          </a>
          <a
            href="https://skysports.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-semibold transition-colors hover:border-primary hover:bg-secondary"
          >
            Sky Sports Latest Football News
          </a>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((option) => (
            <button
              key={option}
              onClick={() => setCompetition(option)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                competition === option
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        {data?.warnings?.length ? (
          <p className="mt-4 rounded-md border border-border/60 bg-card p-3 text-xs text-muted-foreground">
            {data.warnings.join(" · ")}
          </p>
        ) : null}

        {isLoading && <p className="mt-8 text-sm text-muted-foreground">Loading fixtures…</p>}

        {isError && (
          <div className="mt-8 glass-card rounded-xl p-6">
            <p className="font-semibold">Couldn&apos;t load fixtures</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The fixture feed didn&apos;t respond. Try again in a moment.
            </p>
            <Button className="mt-4" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        )}

        {!isLoading && !isError && grouped.length === 0 && (
          <p className="mt-8 glass-card rounded-xl p-6 text-muted-foreground">
            No fixtures in the next 7 days.
          </p>
        )}

        <div className="mt-6 space-y-6">
          {grouped.map(([day, list]) => (
            <section key={day} className="overflow-hidden glass-card rounded-xl">
              <h2 className="border-b border-border/60 bg-secondary/50 px-4 py-2 text-sm font-bold uppercase tracking-wide">
                {dayLabel(list[0]!.kickoff)}
              </h2>
              {list.map((f) => (
                <FixtureRow key={f.id} f={f} />
              ))}
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
