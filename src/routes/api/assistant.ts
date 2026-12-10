import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { convertToModelMessages, stepCountIs, streamText, tool, type UIMessage } from "ai";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
// Ordered preference; the first one Groq still offers is used, so a retired model can't break the tab.
const GROQ_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
let cachedModel: { id: string; at: number } | undefined;

async function pickGroqModel(apiKey: string): Promise<string> {
  if (cachedModel && Date.now() - cachedModel.at < 10 * 60_000) return cachedModel.id;
  try {
    const r = await fetch(`${GROQ_BASE_URL}/models`, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (r.ok) {
      const ids = new Set(((await r.json()) as { data: { id: string }[] }).data.map((m) => m.id));
      const id = GROQ_MODELS.find((m) => ids.has(m)) ?? GROQ_MODELS[0]!;
      cachedModel = { id, at: Date.now() };
      return id;
    }
  } catch {
    // fall through to the default
  }
  return GROQ_MODELS[0]!;
}


function userClient(token: string) {
  const url = process.env['SUPABASE_URL']!;
  const key = process.env['SUPABASE_PUBLISHABLE_KEY']!;
  return createClient<Database>(url, key, {
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        h.set("apikey", key);
        h.set("Authorization", `Bearer ${token}`);
        return fetch(input, { ...init, headers: h });
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const Route = createFileRoute("/api/assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        if (!token) return new Response("Unauthorized", { status: 401 });
        const sb = userClient(token);
        const { data: auth, error: authErr } = await sb.auth.getUser(token);
        if (authErr || !auth.user) return new Response("Unauthorized", { status: 401 });
        const userId = auth.user.id;
        const apiKey = process.env['GROQ_API_KEY'];
        if (!apiKey) return new Response("AI is not configured", { status: 500 });


        const body = (await request.json()) as { message?: UIMessage };
        const message = body.message;
        if (!message || message.role !== "user") return new Response("Bad request", { status: 400 });

        const { data: rows, error: histErr } = await sb
          .from("assistant_messages")
          .select("ui_message_id, role, parts")
          .eq("user_id", userId)
          .order("created_at");
        if (histErr) return new Response(histErr.message, { status: 500 });
        const history: UIMessage[] = (rows ?? []).map((r) => ({
          id: r.ui_message_id,
          role: r.role as UIMessage["role"],
          parts: r.parts as UIMessage["parts"],
        }));

        const { error: insErr } = await sb.from("assistant_messages").insert({
          user_id: userId,
          ui_message_id: message.id,
          role: "user",
          parts: message.parts as never,
        });
        if (insErr) return new Response(insErr.message, { status: 500 });
        const all = [...history, message];
        // Send only recent text turns to the model (no old tool payloads) to fit Groq's free-tier limit.
        const recent: UIMessage[] = all
          .slice(-8)
          .map((m) => ({ ...m, parts: m.parts.filter((p) => p.type === "text" && p.text.trim()) }))
          .filter((m) => m.parts.length > 0);

        const { data: profile } = await sb.from("profiles").select("display_name").eq("id", userId).maybeSingle();

        const tools = {
          get_my_predictions: tool({
            description:
              "Get the current player's predictions with fixture details, actual result and points earned. Optionally filter by game week.",
            inputSchema: z.object({ game_week: z.number().nullable() }),
            execute: async ({ game_week }) => {
              let q = sb
                .from("predictions")
                .select("home_score, away_score, is_joker, fixture:fixtures!inner(id, home_team, away_team, kickoff, game_week, competition, home_score, away_score)")
                .eq("user_id", userId);
              if (game_week != null) q = q.eq("fixture.game_week", game_week);
              const { data, error } = await q;
              if (error) return { error: error.message };
              const { data: pts } = await sb.from("prediction_points").select("fixture_id, points, base_points").eq("user_id", userId);
              const pmap = new Map((pts ?? []).map((p) => [p.fixture_id, p]));
              // Trim to essential fields so the tool output stays well within Groq's prompt token limit.
              const rows = (data ?? []).map((p) => {
                const f = p.fixture as unknown as { id: string; home_team: string; away_team: string; game_week: number | null };
                return {
                  match: `${f.home_team} v ${f.away_team}`,
                  game_week: f.game_week,
                  points: pmap.get(f.id)?.points ?? null,
                  joker: p.is_joker,
                };
              });
              const total_points = rows.reduce((sum, r) => sum + (r.points ?? 0), 0);
              if (game_week != null) return { total_points, predictions: rows };
              // All weeks: per-week summary only, to stay under Groq's free-tier token limit.
              const weeks: Record<number, { points: number; picks: number; jokers: number }> = {};
              for (const r of rows) {
                const w = (weeks[r.game_week ?? 0] ??= { points: 0, picks: 0, jokers: 0 });
                w.points += r.points ?? 0;
                w.picks += 1;
                if (r.joker) w.jokers += 1;
              }
              return { total_points, by_game_week: weeks, note: "Call again with a game_week for individual picks." };
            },
          }),
          get_fixtures: tool({
            description: "Get fixtures and results for one game week (or the latest 30 if none given).",
            inputSchema: z.object({ game_week: z.number().nullable() }),
            execute: async ({ game_week }) => {
              let q = sb.from("fixtures").select("home_team, away_team, kickoff, game_week, home_score, away_score").order("kickoff", { ascending: false });
              if (game_week != null) q = q.eq("game_week", game_week);
              const { data, error } = await q.limit(30);
              return error ? { error: error.message } : data;
            },
          }),
          get_league_table: tool({
            description: "Get the overall league table (all players' total points).",
            inputSchema: z.object({}),
            execute: async () => {
              const { data, error } = await sb.from("league_table").select("display_name, points, played, exact_scores, correct_outcomes, events_won, user_id").order("points", { ascending: false });
              if (error) return { error: error.message };
              return (data ?? []).map((r, i) => ({ position: i + 1, player: r.display_name, is_me: r.user_id === userId, points: r.points, played: r.played, exact_scores: r.exact_scores, correct_outcomes: r.correct_outcomes, weeks_won: r.events_won }));
            },
          }),
          get_game_week_table: tool({
            description: "Get standings for a specific game week.",
            inputSchema: z.object({ game_week: z.number() }),
            execute: async ({ game_week }) => {
              const { data, error } = await sb.from("game_week_table").select("display_name, points, played, exact_scores, correct_outcomes, user_id").eq("game_week", game_week).order("points", { ascending: false });
              if (error) return { error: error.message };
              return (data ?? []).map((r, i) => ({ position: i + 1, player: r.display_name, is_me: r.user_id === userId, points: r.points, played: r.played, exact_scores: r.exact_scores, correct_outcomes: r.correct_outcomes }));
            },
          }),
        };

        // Groq rejects `reasoning_content` when assistant turns are replayed, so strip it.
        const groqFetch: typeof fetch = async (input, init) => {
          if (init?.body && typeof init.body === "string") {
            try {
              const parsed = JSON.parse(init.body) as { messages?: Record<string, unknown>[] };
              if (Array.isArray(parsed.messages)) {
                for (const m of parsed.messages) delete m['reasoning_content'];
                init = { ...init, body: JSON.stringify(parsed) };
              }
            } catch {
              // leave the body untouched if it is not JSON
            }
          }
          return fetch(input, init);
        };

        const groq = createOpenAICompatible({
          name: "groq",
          baseURL: GROQ_BASE_URL,
          apiKey,
          fetch: groqFetch,
        });


        let result;
        try {
          result = streamText({
            model: groq.chatModel(await pickGroqModel(apiKey)),
            system: `You are "The Gaffer", the friendly assistant for "Guinness Drinkers Footy Predictor" football score predictor. You are talking to ${profile?.display_name ?? "a player"}. Scoring: exact score 5 pts, correct result 3 pts, one team's goals right 1 pt, otherwise 0; a joker doubles the points; no pick before kickoff = 0. Always use the tools to look up real data before answering — never guess. Refer to "you"/"your" for this player. Keep answers short, cheerful and use British football language. Times are UK (Europe/London). Current time: ${new Date().toISOString()}.`,
            messages: await convertToModelMessages(recent),
            tools,
            stopWhen: stepCountIs(10),
            abortSignal: request.signal,
          });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          console.error("assistant groq call failed", msg);
          if (msg.includes("429")) return new Response("Too many questions right now — try again in a minute.", { status: 429 });
          if (msg.includes("401") || msg.includes("403")) return new Response("The Gaffer's AI key isn't working. Ask the admin to check it.", { status: 502 });
          return new Response("Sorry, something went wrong answering that.", { status: 502 });
        }

        return result.toUIMessageStreamResponse({
          originalMessages: all,
          onFinish: async ({ responseMessage }) => {
            const parts = responseMessage.parts ?? [];
            const hasContent = parts.some(
              (p) => p.type !== "step-start" && !(p.type === "text" && !p.text.trim()),
            );
            if (!hasContent) return;
            const { error } = await sb.from("assistant_messages").insert({
              user_id: userId,
              ui_message_id: responseMessage.id,
              role: "assistant",
              parts: parts as never,
            });
            if (error) console.error("assistant save failed", error);
          },
          onError: (e) => {
            const msg = e instanceof Error ? e.message : String(e);
            console.error("assistant stream error", msg);
            if (msg.includes("429") || msg.includes("tokens per minute") || msg.includes("rate limit")) return "The Gaffer is a bit busy — try again in a minute.";
            if (msg.includes("401") || msg.includes("403")) return "The Gaffer's AI key isn't working. Ask the admin to check it.";
            return "Sorry, something went wrong answering that.";
          },
        });

      },
    },
  },
});
