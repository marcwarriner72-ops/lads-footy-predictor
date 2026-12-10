import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { BookOpen, Search, AlertTriangle, Trophy, Scale, Users, LifeBuoy, ShieldCheck, Sparkles, Share2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/guidebook")({
  head: () => ({
    meta: [
      { title: "Guidebook — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "The official guide to scoring, rules, leaderboards and FAQs for Guinness Drinkers Footy Predictor." },
      { property: "og:title", content: "Guidebook — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "Scoring, rules, leaderboards and FAQs explained." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GuidebookPage,
});

type Block =
  | { t: "h"; text: string }
  | { t: "p"; text: string }
  | { t: "ul"; items: string[] }
  | { t: "alert"; text: string };

type Section = { id: string; title: string; icon: typeof BookOpen; blocks: Block[] };

const SECTIONS: Section[] = [
  {
    id: "how",
    title: "How It Works",
    icon: Trophy,
    blocks: [
      { t: "p", text: "Each game week the admin publishes a set of fixtures. Predict the final score of every match before it kicks off." },
      { t: "h", text: "Point scoring" },
      { t: "ul", items: ["Exact score: 5 points", "Correct result (win, draw or loss): 3 points", "Wrong result but one team's goals right: 1 point", "Anything else or no pick: 0 points"] },
      { t: "h", text: "Locks and deadlines" },
      { t: "ul", items: ["Each prediction locks at that match's kick-off time.", "You can edit any pick freely until kick-off.", "Missed picks automatically receive 2-1 (home-away), or your chosen scoreline if Auto-Pick is enabled."] },
      { t: "alert", text: "Once a match kicks off, your prediction is locked and cannot be changed by you." },
    ],
  },
  {
    id: "rules",
    title: "The Rules",
    icon: Scale,
    blocks: [
      { t: "h", text: "Correct scorelines" },
      { t: "p", text: "Scores are judged on the result after 90 minutes plus stoppage time. Extra time and penalties do not count." },
      { t: "h", text: "Jokers" },
      { t: "ul", items: ["Play your joker once per game week to double that match's points (×2).", "Jokers lock at kick-off like any other pick."] },
      { t: "alert", text: "The admin's decision on results and disputes is final." },
    ],
  },
  {
    id: "autopick",
    title: "Auto-Pick Safety Net",
    icon: ShieldCheck,
    blocks: [
      { t: "p", text: "Forgot to predict a match? From 24 November 2026, missed predictions receive a 2-1 home-away scoreline even when Auto-Pick is switched off. Existing predictions and past weeks are unchanged." },
      { t: "h", text: "How to set it up" },
      { t: "ul", items: ["Switch custom Auto-Pick on or off on Account or at the top of Predict.", "When enabled, choose your fallback scoreline: 1-1, 2-0 or 2-1.", "When disabled, any missing prediction defaults to 2-1 (2 home goals, 1 away goal).", "Automatic predictions show a small 'Auto' badge and earn points under the normal scoring rules.", "The check runs every 15 minutes after kick-off, so your automatic pick may take up to 15 minutes to appear.", "Predictions you have already submitted are never replaced."] },
      { t: "alert", text: "Your Auto-Pick settings lock as soon as the first game of a gameweek kicks off, and unlock only once the final match of that gameweek finishes." },
    ],
  },
  {
    id: "autojoker",
    title: "Universal Auto-Joker",
    icon: Sparkles,
    blocks: [
      { t: "p", text: "Every player gets one double-points Joker per gameweek." },
      { t: "ul", items: ["Pick your Joker manually on any match before it kicks off.", "Forget to pick one? At kick-off the system automatically applies it to the first fixture on the gameweek list — or your earliest predicted match that gameweek if you missed the opener.", "Automatic Jokers show a small 'Auto-Joker' badge on the match card."] },
      { t: "alert", text: "No player ever misses out on double points." },
    ],
  },
  {
    id: "recap",
    title: "Weekend Recap Cards",
    icon: Share2,
    blocks: [
      { t: "p", text: "Once every match in a gameweek has finished, you can create a visual summary card of your predictions and points." },
      { t: "ul", items: ["On Predict, choose a finished game week under 'Locked & settled'.", "Tap Share Weekend Recap to see your card: your name, gameweek, total points, every pick vs the final score, and your Joker.", "Share it straight to WhatsApp or social media, or download the image / copy a text summary."] },
    ],
  },
  {
    id: "leaderboard",
    title: "Leaderboard & Leagues",
    icon: Users,
    blocks: [
      { t: "h", text: "Overall table" },
      { t: "p", text: "The Table tab shows overall standings for every player, plus a view for each individual game week." },
      { t: "h", text: "Weekly and monthly glory" },
      { t: "p", text: "The top scorer each game week earns the bragging rights. Monthly awards may be announced by the admin in Chat." },
      { t: "h", text: "Private mini-leagues" },
      { t: "p", text: "Guinness Drinkers Footy Predictor is one private league. To bring in new players, share the app link — they sign up and appear in the table automatically." },
    ],
  },
  {
    id: "faq",
    title: "FAQs & Support",
    icon: LifeBuoy,
    blocks: [
      { t: "h", text: "When do results update?" },
      { t: "p", text: "Results are entered after full time, and points appear in the table straight away." },
      { t: "h", text: "Where are live scores?" },
      { t: "p", text: "Use the Live Scores and Live Fixtures tabs at the top for links to live match coverage." },
      { t: "h", text: "The app looks stuck" },
      { t: "ul", items: ["Pull down to refresh or reopen the app.", "Sign out and back in from Account.", "Still stuck? Ask in Chat or ask the Gaffer."] },
      { t: "h", text: "Kick-off reminders" },
      { t: "p", text: "Go to Account and tap Enable Reminders. On iPhone, add the app to your Home Screen first." },
    ],
  },
];

function blockText(b: Block) {
  return b.t === "ul" ? b.items.join(" ") : b.text;
}

function Highlight({ text, q }: { text: string; q: string }): ReactNode {
  if (!q) return text;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return parts.map((p, i) =>
    p.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} className="rounded bg-primary/25 px-0.5 text-foreground">{p}</mark>
    ) : (
      p
    ),
  );
}

function GuidebookPage() {
  const [active, setActive] = useState(SECTIONS[0]!.id);
  const [q, setQ] = useState("");
  const query = q.trim();

  const matches = useMemo(() => {
    if (!query) return SECTIONS;
    const lq = query.toLowerCase();
    return SECTIONS.filter(
      (s) => s.title.toLowerCase().includes(lq) || s.blocks.some((b) => blockText(b).toLowerCase().includes(lq)),
    );
  }, [query]);

  const shown = query ? matches : SECTIONS.filter((s) => s.id === active);

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-4 py-6">
        <header className="mb-6 text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
            <BookOpen className="size-6" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Guinness Drinkers Footy Predictor</p>
          <h1 className="text-2xl font-black uppercase tracking-tight sm:text-3xl">Comprehensive Official Guidebook</h1>
        </header>

        <div className="relative mb-6">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search the Guidebook"
            className="h-11 pl-9 font-medium"
            aria-label="Search the Guidebook"
          />
        </div>

        <div className="grid gap-6 md:grid-cols-[220px_1fr]">
          <aside className="md:sticky md:top-56 md:self-start">
            <nav className="flex gap-2 overflow-x-auto md:flex-col" aria-label="Guidebook sections">
              {SECTIONS.map((s) => {
                const isActive = !query && s.id === active;
                const dim = query && !matches.includes(s);
                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      setQ("");
                      setActive(s.id);
                    }}
                    className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-all ${
                      isActive
                        ? "border-primary bg-primary text-primary-foreground shadow-md"
                        : "border-border bg-card/70 text-foreground hover:bg-secondary"
                    } ${dim ? "opacity-40" : ""}`}
                  >
                    <s.icon className="size-4" />
                    {s.title}
                  </button>
                );
              })}
            </nav>
          </aside>

          <main className="space-y-6">
            {shown.length === 0 && (
              <p className="rounded-2xl border border-border bg-card p-6 text-center text-muted-foreground">
                Nothing matches “{query}”.
              </p>
            )}
            {shown.map((s) => (
              <article
                key={s.id + query}
                className="animate-in fade-in slide-in-from-bottom-2 rounded-2xl border border-border bg-card/95 p-6 shadow-xl duration-300 sm:p-8"
                style={{ backgroundImage: "radial-gradient(circle at top left, color-mix(in oklab, var(--primary) 8%, transparent), transparent 60%)" }}
              >
                <h2 className="mb-4 flex items-center gap-2 border-b border-border pb-3 text-xl font-black">
                  <s.icon className="size-5 text-primary" />
                  <Highlight text={s.title} q={query} />
                </h2>
                <div className="space-y-3 leading-relaxed">
                  {s.blocks.map((b, i) => {
                    if (b.t === "h")
                      return <h3 key={i} className="pt-2 text-base font-bold text-primary"><Highlight text={b.text} q={query} /></h3>;
                    if (b.t === "p") return <p key={i} className="text-foreground/90"><Highlight text={b.text} q={query} /></p>;
                    if (b.t === "ul")
                      return (
                        <ul key={i} className="list-disc space-y-1 pl-5 marker:text-primary">
                          {b.items.map((it) => <li key={it}><Highlight text={it} q={query} /></li>)}
                        </ul>
                      );
                    return (
                      <div key={i} className="flex gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm font-semibold">
                        <AlertTriangle className="size-5 shrink-0 text-destructive" />
                        <span><Highlight text={b.text} q={query} /></span>
                      </div>
                    );
                  })}
                </div>
              </article>
            ))}
          </main>
        </div>
      </div>
    </AppShell>
  );
}
