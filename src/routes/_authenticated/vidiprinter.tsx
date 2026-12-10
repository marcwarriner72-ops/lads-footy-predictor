import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Tv, RotateCcw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { getVidiprinterFeed } from "@/lib/vidiprinter.functions";
import type { FeedLine } from "@/lib/vidiprinter";
import { useStoredState } from "@/hooks/useStoredState";
import { cn } from "@/lib/utils";
import { playTypeClick } from "@/lib/sounds";

export const Route = createFileRoute("/_authenticated/vidiprinter")({
  head: () => ({
    meta: [
      { title: "Vidiprinter — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "Old-school teletext vidiprinter with goals and results from the top four English tiers and international football." },
      { property: "og:title", content: "Vidiprinter — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "Goals, red cards and full-time results, printed live teletext style." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VidiprinterPage,
});

type Filter = "all" | "domestic" | "international";
const FILTERS: Array<[Filter, string]> = [["all", "All"], ["domestic", "Top 4 Tiers"], ["international", "Internationals"]];

function VidiprinterPage() {
  const fetchFeed = useServerFn(getVidiprinterFeed);
  const [filter, setFilter] = useStoredState<Filter>("vidiprinter-filter", "all");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["vidiprinter"],
    queryFn: () => fetchFeed(),
    refetchInterval: 60_000,
  });

  const [printed, setPrinted] = useState<FeedLine[]>([]);
  const [typing, setTyping] = useState("");
  const [run, setRun] = useState(0);
  const printedIds = useRef(new Set<string>());
  const queue = useRef<FeedLine[]>([]);
  const screen = useRef<HTMLDivElement>(null);

  useEffect(() => {
    for (const line of data?.lines ?? []) {
      if (!printedIds.current.has(line.id) && !queue.current.some((q) => q.id === line.id)) queue.current.push(line);
    }
  }, [data, run]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      if (cancelled) return;
      const line = queue.current.shift();
      if (!line) { timer = setTimeout(next, 500); return; }
      printedIds.current.add(line.id);
      let i = 0;
      const tick = () => {
        if (cancelled) return;
        i++;
        setTyping(line.text.slice(0, i));
        if (line.text[i - 1] !== " ") playTypeClick();
        if (i < line.text.length) timer = setTimeout(tick, 28);
        else {
          setPrinted((p) => [...p, line]);
          setTyping("");
          timer = setTimeout(next, 900);
        }
      };
      tick();
    };
    next();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [run]);

  useEffect(() => {
    screen.current?.scrollTo({ top: screen.current.scrollHeight });
  }, [printed, typing]);

  function replay() {
    printedIds.current.clear();
    queue.current = [];
    setPrinted([]);
    setTyping("");
    setRun((r) => r + 1);
  }

  const visible = printed.filter((l) => filter === "all" || l.group === filter);
  const dayLabel = data?.day
    ? new Date(`${data.day.slice(0, 4)}-${data.day.slice(4, 6)}-${data.day.slice(6)}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
    : null;

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Tv className="size-7 text-primary" />
          <h1 className="font-display text-3xl tracking-wide text-primary">Vidiprinter</h1>
          <span className="ml-auto text-xs font-semibold text-muted-foreground">
            {data?.live ? `${data.live} live now` : dayLabel ? `Latest: ${dayLabel}` : ""}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                filter === value ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={replay}>
            <RotateCcw className="size-4" /> Replay
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border-4 border-border shadow-lg">
          <div className="teletext-screen flex items-center justify-between px-4 py-2 font-mono text-xs uppercase tracking-widest">
            <span className="text-teletext-alert">P302 Football</span>
            <span>Vidiprinter</span>
          </div>
          <div ref={screen} className="teletext-screen h-[60vh] overflow-y-auto px-4 py-3 font-mono text-sm uppercase leading-relaxed sm:text-base">
            {isLoading && <p className="text-teletext-dim">Connecting to the wire…</p>}
            {isError && <p className="text-teletext-alert">Feed unavailable. Trying again shortly…</p>}
            {data && data.lines.length === 0 && <p className="text-teletext-dim">No matches in the last week. Awaiting stream…</p>}
            {visible.map((l) => (
              <p key={l.id} className={cn("break-words", l.text.startsWith("FULL TIME") && "text-teletext-alert")}>{l.text}</p>
            ))}
            {typing && (
              <p className="break-words">
                {typing}
                <span className="ml-1 inline-block h-4 w-2 animate-pulse bg-teletext-fg align-middle" />
              </p>
            )}
            {!typing && data && data.lines.length > 0 && <span className="inline-block h-4 w-2 animate-pulse bg-teletext-fg align-middle" />}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Premier League, Championship, League One, League Two and international matches. Checks for new goals every minute. Reference only — doesn&apos;t affect your predictions.
        </p>
      </div>
    </AppShell>
  );
}
