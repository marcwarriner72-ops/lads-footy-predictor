import { BrandName } from "@/components/BrandName";
import { createFileRoute, Link } from "@tanstack/react-router";

import { CheltenhamBar } from "@/components/CheltenhamBar";
import { NextFixtureCountdown } from "@/components/NextFixtureCountdown";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Guinness Drinkers Footy Predictor — Football Score Predictor Game" },
      {
        name: "description",
        content:
          "Predict football scorelines, score 5, 3 or 1 points a match, climb the league table and chat live with the other players. A midget free zone",
      },
      { property: "og:title", content: "Guinness Drinkers Footy Predictor — Football Score Predictor Game" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content:
          "Predict football scorelines, score 5, 3 or 1 points a match, climb the league table and chat live with the other players. A midget free zone",
      },
    ],
  }),
  component: Landing,
});

const rules = [
  { pts: "5", label: "Exact score", detail: "You nailed the full scoreline." },
  { pts: "3", label: "Correct result", detail: "Right winner or a draw, wrong score." },
  { pts: "1", label: "One team right", detail: "Wrong result, but one side's goals spot on." },
];

function Landing() {
  return (
    <div className="min-h-screen">
      <CheltenhamBar />
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-6">
        <BrandName className="text-xl sm:text-2xl" />
        <Link
          to="/auth"
          className="rounded-md border border-primary/40 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
        >
          Sign in
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-20">
        <section className="pt-10 sm:pt-20">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-accent">
            Score predictor
          </p>
          <h1 className="mt-4 text-6xl leading-[0.95] text-foreground sm:text-8xl">
            Call the score.
            <br />
            <span className="text-primary">Top the table.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Enter a scoreline for every fixture before kick-off, bank points when the whistle goes,
            and settle it in the live chat.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/auth"
              className="rounded-md bg-primary px-6 py-3 font-semibold text-primary-foreground shadow-[var(--shadow-glow)] transition-transform hover:scale-[1.02]"
            >
              Play now
            </Link>
            <Link
              to="/auth"
              className="rounded-md border border-border px-6 py-3 font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              I have an account
            </Link>
          </div>
        </section>

        <section className="mt-16">
          <NextFixtureCountdown />
        </section>

        <section className="mt-20 grid gap-4 sm:grid-cols-3">
          {rules.map((r) => (
            <div key={r.pts} className="glass-card rounded-xl p-6">
              <div className="font-display text-6xl text-primary">{r.pts}</div>
              <div className="mt-2 font-semibold">{r.label}</div>
              <p className="mt-1 text-sm text-muted-foreground">{r.detail}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
