import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink } from "lucide-react";

const FLASHSCORE_URL = "https://m.flashscore.com/";

const QUICK_LINKS = [
  {
    label: "Premier League",
    href: "https://www.flashscore.com/football/england/premier-league/",
  },
  {
    label: "Championship",
    href: "https://www.flashscore.com/football/england/championship/",
  },
  {
    label: "League One",
    href: "https://www.flashscore.com/football/england/league-one/",
  },
  {
    label: "League Two",
    href: "https://www.flashscore.com/football/england/league-two/",
  },
];

export const Route = createFileRoute("/scores")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Live Scores Hub — FlashScore | Guinness Drinkers Footy Predictor" },
      {
        name: "description",
        content:
          "Launch live football scores, audio commentary and official stats trackers from FlashScore in a secure matchday window.",
      },
      { property: "og:title", content: "Live Scores Hub — FlashScore | Guinness Drinkers Footy Predictor" },
      {
        property: "og:description",
        content:
          "Launch live football scores, audio commentary and official stats trackers from FlashScore in a secure matchday window.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://soccer-sensation-stats.lovable.app/scores" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://soccer-sensation-stats.lovable.app/scores" }],
  }),
  component: ScoresPage,
});

function ScoresPage() {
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
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <h1 className="font-display text-4xl tracking-wide text-accent-pitch">Live Scores Hub</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Select a competition below to launch live, second-by-second audio, match commentary, and
          official stats trackers in a secure matchday window.
        </p>

        <div className="mt-6 glass-card rounded-2xl p-4 sm:p-6">
          <div className="rounded-xl bg-background/40 p-6 text-center sm:p-8">
            <h2 className="font-display text-2xl tracking-wide text-foreground">
              FlashScore Matchday Centre
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              FlashScore can&apos;t be shown inside the app, but you can open it in a fresh tab
              without losing your place.
            </p>

            <a
              href={FLASHSCORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-accent-pitch px-8 py-3.5 text-base font-bold text-accent-pitch-foreground transition-[filter,transform] hover:brightness-110 active:translate-y-px"
            >
              Open FlashScore
              <ExternalLink className="size-4" />
            </a>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {QUICK_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative flex items-center justify-between gap-3 overflow-hidden rounded-xl glass-card p-5 transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-glow"
              >
                <span className="absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-black/[0.08] opacity-0 transition-opacity group-hover:opacity-100" />
                <div className="relative z-10 flex flex-col">
                  <span className="font-display text-lg tracking-wide text-foreground">
                    {link.label}
                  </span>
                  <span className="text-xs text-muted-foreground">Live scores &amp; stats</span>
                </div>
                <ExternalLink className="relative z-10 size-5 text-accent-pitch transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Link
            to="/fixtures"
            className="flex-1 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-semibold transition-colors hover:border-primary hover:bg-secondary"
          >
            Our 7-day fixtures
          </Link>
        </div>
      </main>
    </div>
  );
}
