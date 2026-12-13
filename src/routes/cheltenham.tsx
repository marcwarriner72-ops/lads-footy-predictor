import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, Check, Copy, Share2, Trophy } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/cheltenham")({
  head: () => ({
    meta: [
      { title: "Cheltenham 2027 — Guinness Drinkers Footy Predictor" },
      {
        name: "description",
        content:
          "Countdown to the 2027 Cheltenham Gold Cup, the festival week calendar and all four days: Champion Day, Style Wednesday, St Patrick's Thursday and Gold Cup Day.",
      },
      { property: "og:title", content: "Cheltenham 2027 — Guinness Drinkers Footy Predictor" },
      {
        property: "og:description",
        content: "Live countdown to the 2027 Gold Cup plus the full Cheltenham Festival week.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CheltenhamPage,
});

const CHELTENHAM_PREDICTOR_URL = "https://cheltenham-predictor-warriner.vercel.app/";

// Gold Cup: Friday 19 March 2027, 16:00 UK time
const GOLD_CUP = new Date("2027-03-19T16:00:00Z");
const FESTIVAL_DAYS = [16, 17, 18, 19];
const GOLD_CUP_DAY = 19;

const days = [
  { name: "Champion Day", date: "Tuesday 16 March" },
  { name: "Style Wednesday", date: "Wednesday 17 March" },
  { name: "St Patrick's Thursday", date: "Thursday 18 March" },
  { name: "Gold Cup Day", date: "Friday 19 March", tag: "GOLD CUP 16:00" },
];

function useCountdown(target: Date) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const diff = Math.max(0, target.getTime() - now);
  const total = Math.floor(diff / 1000);
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    mins: Math.floor((total % 3600) / 60),
    secs: total % 60,
  };
}

// March 2027 starts on a Monday
const MARCH_2027_OFFSET = 0;
const MARCH_DAYS = 31;

function CheltenhamPage() {
  const c = useCountdown(GOLD_CUP);
  const [copied, setCopied] = useState(false);

  async function copyInviteLink() {
    try {
      await navigator.clipboard.writeText(CHELTENHAM_PREDICTOR_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function shareInviteLink() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Cheltenham Festival Predictor",
          text: "Coming soon — Cheltenham Festival Predictor. One pick per race, all 28 races, 16–19 March 2027. Get signed up ready:",
          url: CHELTENHAM_PREDICTOR_URL,
        });
        return;
      } catch {
        return;
      }
    }
    await copyInviteLink();
  }

  const cells: (number | null)[] = [
    ...Array.from({ length: MARCH_2027_OFFSET }, () => null),
    ...Array.from({ length: MARCH_DAYS }, (_, i) => i + 1),
  ];

  const units = [
    { value: c.days, label: "Days" },
    { value: c.hours, label: "Hrs" },
    { value: c.mins, label: "Min" },
    { value: c.secs, label: "Sec" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 py-4">
          <Link
            to="/"
            aria-label="Back"
            className="flex size-10 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-secondary/70"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <h1 className="font-display text-3xl tracking-wide text-accent sm:text-4xl">
            CHELTENHAM 2027
          </h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 pb-20">
        <Card className="p-5 text-center">
          <div className="flex items-center justify-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            <Trophy className="size-4 text-accent" />
            Gold Cup countdown
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Friday 19 March 2027 · 16:00</p>
          <div className="mt-4 grid grid-cols-4 gap-2 sm:gap-3">
            {units.map((u) => (
              <div key={u.label} className="rounded-xl border border-accent/40 py-3">
                <div className="font-display text-3xl text-accent sm:text-4xl">{u.value}</div>
                <div className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {u.label}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="border-accent/60 p-5 text-center">
          <div className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            Coming soon
          </div>
          <h2 className="mt-2 font-display text-3xl tracking-wide text-accent">
            CHELTENHAM FESTIVAL PREDICTOR
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            One pick per race, all 28 races across the four days. Invite your mates and get
            them signed up ready for March:
          </p>
          <a
            href={CHELTENHAM_PREDICTOR_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-4 block break-all rounded-xl border border-accent/40 bg-secondary/40 px-3 py-3 font-semibold text-accent underline-offset-4 hover:underline"
          >
            https://cheltenham-predictor-warriner.vercel.app/
          </a>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={copyInviteLink}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-secondary px-3 py-3 font-semibold text-foreground transition-colors hover:bg-secondary/70"
            >
              {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
              {copied ? "Copied" : "Copy link"}
            </button>
            <button
              type="button"
              onClick={shareInviteLink}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-3 py-3 font-semibold text-accent-foreground transition-opacity hover:opacity-90"
            >
              <Share2 className="size-5" />
              Invite friends
            </button>
          </div>
        </Card>

        <Card className="overflow-hidden p-0">
          <div className="p-5">
            <div className="flex items-center gap-2">
              <CalendarDays className="size-6 text-primary" />
              <h2 className="font-display text-2xl tracking-wide">MARCH 2027</h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Festival week: Tuesday 16 – Friday 19 March
            </p>
          </div>
          <div className="border-t border-border/60 p-3">
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <div key={`${d}-${i}`} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1 text-center">
              {cells.map((d, i) => (
                <div
                  key={i}
                  className={cn(
                    "rounded-lg py-3 text-sm",
                    d == null && "opacity-0",
                    d != null && "bg-secondary/40 text-foreground",
                    d != null &&
                      FESTIVAL_DAYS.includes(d) &&
                      "bg-primary font-bold text-primary-foreground",
                    d === GOLD_CUP_DAY && "bg-accent font-bold text-accent-foreground",
                  )}
                >
                  {d ?? ""}
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden p-0">
          <h2 className="p-5 font-display text-2xl tracking-wide">THE FOUR DAYS</h2>
          <ul>
            {days.map((d) => (
              <li
                key={d.name}
                className="flex items-center justify-between gap-3 border-t border-border/60 px-5 py-4"
              >
                <div>
                  <div className="font-semibold text-foreground">{d.name}</div>
                  <div className="text-sm text-muted-foreground">{d.date}</div>
                </div>
                {d.tag && (
                  <span className="rounded-full border border-accent/50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent">
                    {d.tag}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </main>
    </div>
  );
}
