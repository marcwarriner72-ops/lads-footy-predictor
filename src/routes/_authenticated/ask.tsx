import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useMemo } from "react";
import { Goal, RotateCcw } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Tool, ToolContent, ToolHeader, ToolOutput } from "@/components/ai-elements/tool";

export const Route = createFileRoute("/_authenticated/ask")({
  head: () => ({
    meta: [
      { title: "Ask the Gaffer — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "Ask the AI Gaffer about your predictions, results, points and table position." },
      { property: "og:title", content: "Ask the Gaffer — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "Personalised AI answers about your picks and points." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AskPage,
});

const STARTERS = [
  "How many points did I get last game week?",
  "Where am I in the table?",
  "Which picks earned me 5 points?",
  "How did my jokers do?",
];

function AskPage() {
  const { data: initial, isLoading, refetch } = useQuery({
    queryKey: ["assistant-history"],
    queryFn: async () => {
      const { data, error } = await supabase.from("assistant_messages").select("ui_message_id, role, parts").order("created_at");
      if (error) throw error;
      return (data ?? []).map((r) => ({ id: r.ui_message_id, role: r.role, parts: r.parts }) as unknown as UIMessage);
    },
    staleTime: Infinity,
  });

  async function reset() {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    await supabase.from("assistant_messages").delete().eq("user_id", auth.user.id);
    await refetch();
  }

  return (
    <AppShell>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
            <Goal className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Ask the Gaffer</h1>
            <p className="text-xs text-muted-foreground">Your picks, results and points — just ask.</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={reset}>
          <RotateCcw className="size-4" /> New conversation
        </Button>
      </div>
      {isLoading || !initial ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <ChatWindow key={initial.length === 0 ? "empty" : initial[0]!.id} initial={initial} />
      )}
    </AppShell>
  );
}

function ChatWindow({ initial }: { initial: UIMessage[] }) {
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/assistant",
        headers: async (): Promise<Record<string, string>> => {
          const { data } = await supabase.auth.getSession();
          const t = data.session?.access_token;
          return t ? { Authorization: `Bearer ${t}` } : {};
        },
        prepareSendMessagesRequest: ({ messages, headers }) => ({
          headers: headers ?? {},
          body: { message: messages[messages.length - 1] },
        }),
      }),
    [],
  );
  const { messages, sendMessage, status, stop, error } = useChat({ id: "gaffer", messages: initial, transport });

  const send = (text: string) => {
    if (!text.trim() || status === "streaming" || status === "submitted") return;
    sendMessage({ text });
  };

  return (
    <div className="glass-card flex h-[calc(100vh-22rem)] min-h-[420px] flex-col rounded-xl border border-border">
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState title="Ask me anything about your game" description="Try one of these:">
              <div className="mt-2 flex flex-col gap-2">
                <p className="font-semibold">Ask me anything about your game</p>
                {STARTERS.map((s) => (
                  <Button key={s} variant="secondary" size="sm" onClick={() => send(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            </ConversationEmptyState>
          ) : (
            messages.map((m) => (
              <Message key={m.id} from={m.role}>
                <MessageContent>
                  {m.parts.map((p, i) => {
                    if (p.type === "text")
                      return m.role === "user" ? <span key={i}>{p.text}</span> : <MessageResponse key={i}>{p.text}</MessageResponse>;
                    if (p.type.startsWith("tool-")) {
                      const tp = p as Extract<UIMessage["parts"][number], { type: `tool-${string}` }> & { state: never; output?: unknown; errorText?: string };
                      return (
                        <Tool key={i} defaultOpen={false}>
                          <ToolHeader type={tp.type as never} state={tp.state} />
                          <ToolContent>
                            <ToolOutput output={tp.output as never} errorText={tp.errorText} />
                          </ToolContent>
                        </Tool>
                      );
                    }
                    return null;
                  })}
                </MessageContent>
              </Message>
            ))
          )}
          {status === "submitted" && <p className="text-sm text-muted-foreground animate-pulse">The Gaffer is checking the books…</p>}
          {error && <p className="text-sm text-destructive">{error.message || "Something went wrong."}</p>}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="border-t border-border p-3">
        <PromptInput onSubmit={(msg) => send(msg.text)}>
          <PromptInputTextarea autoFocus placeholder="e.g. How many points did I get in GW7?" />
          <PromptInputFooter className="justify-end">
            <PromptInputSubmit status={status} onStop={stop} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
