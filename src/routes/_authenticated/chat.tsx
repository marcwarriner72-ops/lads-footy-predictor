import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Send, ImagePlus, Smile, SmilePlus, MoreVertical, Pencil, Trash2, Check, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useCurrentUser } from "@/hooks/useSession";
import { signAvatarUrls, initials } from "@/lib/avatars";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({
    meta: [
      { title: "Players chat — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "Live banter and match talk with everyone in your prediction league." },
      { property: "og:title", content: "Players chat — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "Live banter and match talk with everyone in your prediction league." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatPage,
});

const EMOJIS = ["😂", "⚽", "🔥", "👏", "😡", "😭", "🍺", "🏆", "👍", "👎", "🤡", "😱", "💯", "🙌", "😎", "🤦"];
const REACTIONS = ["👍", "😂", "🔥", "⚽", "😱", "👎"];

type Msg = {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  image_path: string | null;
  edited_at: string | null;
};

function ChatPage() {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: messages = [] } = useQuery({
    queryKey: ["messages"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("id, user_id, content, created_at, image_path, edited_at")
        .order("created_at", { ascending: true })
        .limit(200);
      if (error) throw error;
      return data as Msg[];
    },
  });

  const { data: reactions = [] } = useQuery({
    queryKey: ["message-reactions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("message_reactions")
        .select("id, message_id, user_id, emoji");
      if (error) throw error;
      return data;
    },
  });

  const imagePaths = messages.map((m) => m.image_path).filter(Boolean) as string[];
  const { data: imageUrls } = useQuery({
    queryKey: ["chat-images", imagePaths.join(",")],
    enabled: imagePaths.length > 0,
    staleTime: 1000 * 60 * 60 * 6,
    gcTime: 1000 * 60 * 60 * 24,
    queryFn: async () => {
      const { data } = await supabase.storage
        .from("chat-images")
        .createSignedUrls(imagePaths, 60 * 60 * 24 * 7);
      return Object.fromEntries((data ?? []).map((d) => [d.path, d.signedUrl]));
    },
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("player_directory");
      if (error) throw error;
      return data;
    },
  });

  const { data: avatarUrls } = useQuery({
    queryKey: ["chat-avatars", profiles.map((p) => p.avatar_url).join(",")],
    enabled: profiles.length > 0,
    staleTime: 1000 * 60 * 60 * 6,
    gcTime: 1000 * 60 * 60 * 24,
    queryFn: async () => {
      const map = await signAvatarUrls(profiles.map((p) => p.avatar_url));
      return Object.fromEntries(map);
    },
  });

  const nameById = new Map(profiles.map((p) => [p.id, p.display_name]));
  const avatarById = new Map(
    profiles.map((p) => [p.id, p.avatar_url ? (avatarUrls?.[p.avatar_url] ?? null) : null]),
  );

  useEffect(() => {
    const channel = supabase
      .channel("chat-messages")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => {
        queryClient.invalidateQueries({ queryKey: ["messages"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, () => {
        queryClient.invalidateQueries({ queryKey: ["message-reactions"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function pickFile(f: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    if (f && !f.type.startsWith("image/")) {
      toast.error("Please choose an image");
      return;
    }
    if (f && f.size > 10 * 1024 * 1024) {
      toast.error("Photo must be under 10MB");
      return;
    }
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const content = text.trim();
    if ((!content && !file) || !user) return;
    setSending(true);
    let image_path: string | null = null;
    if (file) {
      const ext = file.name.split(".").pop() || "jpg";
      image_path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("chat-images")
        .upload(image_path, file, { contentType: file.type });
      if (upErr) {
        setSending(false);
        toast.error(upErr.message);
        return;
      }
    }
    const { error } = await supabase.from("messages").insert({ user_id: user.id, content, image_path });
    setSending(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setText("");
    pickFile(null);
    queryClient.invalidateQueries({ queryKey: ["messages"] });
  }

  async function saveEdit(id: string) {
    const content = editText.trim();
    const { error } = await supabase
      .from("messages")
      .update({ content, edited_at: new Date().toISOString() })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    setEditingId(null);
    queryClient.invalidateQueries({ queryKey: ["messages"] });
  }

  async function confirmDelete() {
    const m = messages.find((x) => x.id === deleteId);
    setDeleteId(null);
    if (!m) return;
    const { error } = await supabase.from("messages").delete().eq("id", m.id);
    if (error) { toast.error(error.message); return; }
    if (m.image_path) await supabase.storage.from("chat-images").remove([m.image_path]);
    queryClient.invalidateQueries({ queryKey: ["messages"] });
  }

  async function toggleReaction(messageId: string, emoji: string) {
    if (!user) return;
    const existing = reactions.find(
      (r) => r.message_id === messageId && r.user_id === user.id && r.emoji === emoji,
    );
    const { error } = existing
      ? await supabase.from("message_reactions").delete().eq("id", existing.id)
      : await supabase.from("message_reactions").insert({ message_id: messageId, user_id: user.id, emoji });
    if (error) toast.error(error.message);
    queryClient.invalidateQueries({ queryKey: ["message-reactions"] });
  }

  return (
    <AppShell>
      <h1 className="text-4xl text-foreground">Players chat</h1>

      <Card className="mt-4 flex h-[65vh] flex-col gap-0 overflow-hidden p-0">
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && (
            <p className="text-sm text-muted-foreground">No messages yet — start the banter.</p>
          )}
          {messages.map((m) => {
            const mine = m.user_id === user?.id;
            const who = nameById.get(m.user_id) ?? "Player";
            const src = avatarById.get(m.user_id);
            const img = m.image_path ? imageUrls?.[m.image_path] : null;
            const grouped = new Map<string, { count: number; mine: boolean; names: string[] }>();
            reactions
              .filter((r) => r.message_id === m.id)
              .forEach((r) => {
                const g = grouped.get(r.emoji) ?? { count: 0, mine: false, names: [] };
                g.count++;
                if (r.user_id === user?.id) g.mine = true;
                g.names.push(nameById.get(r.user_id) ?? "Player");
                grouped.set(r.emoji, g);
              });
            return (
              <div
                key={m.id}
                className={cn("group flex items-end gap-2", mine ? "flex-row-reverse" : "flex-row")}
              >
                <Avatar className="size-8 shrink-0">
                  {src && <AvatarImage src={src} alt={`${who}'s profile photo`} />}
                  <AvatarFallback className="text-[10px]">{initials(who)}</AvatarFallback>
                </Avatar>
                <div className={cn("flex max-w-[80%] flex-col", mine ? "items-end" : "items-start")}>
                  <span className="text-xs text-muted-foreground">
                    {mine ? "You" : who} ·{" "}
                    {new Date(m.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {m.edited_at && " · edited"}
                  </span>
                  <div className={cn("mt-1 flex items-center gap-1", mine ? "flex-row-reverse" : "flex-row")}>
                    {editingId === m.id ? (
                      <div className="flex items-center gap-1">
                        <Input
                          autoFocus
                          value={editText}
                          maxLength={1000}
                          onChange={(e) => setEditText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveEdit(m.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="h-9 w-56"
                        />
                        <Button size="icon" variant="ghost" onClick={() => saveEdit(m.id)} aria-label="Save">
                          <Check className="size-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => setEditingId(null)} aria-label="Cancel">
                          <X className="size-4" />
                        </Button>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "overflow-hidden rounded-2xl text-sm",
                          mine
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-secondary-foreground",
                        )}
                      >
                        {m.image_path &&
                          (img ? (
                            <a href={img} target="_blank" rel="noopener noreferrer">
                              <img src={img} alt="Shared photo" className="max-h-72 w-full max-w-xs object-cover" />
                            </a>
                          ) : (
                            <div className="h-40 w-60 animate-pulse bg-muted" />
                          ))}
                        {m.content && <p className="whitespace-pre-wrap break-words px-4 py-2">{m.content}</p>}
                      </div>
                    )}
                    {editingId !== m.id && (
                      <div className="flex opacity-60 transition-opacity group-hover:opacity-100">
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button size="icon" variant="ghost" className="size-7" aria-label="React">
                              <SmilePlus className="size-4" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="flex w-auto gap-1 p-1">
                            {REACTIONS.map((e) => (
                              <button
                                key={e}
                                type="button"
                                onClick={() => toggleReaction(m.id, e)}
                                className="rounded-md p-1 text-xl hover:bg-accent"
                              >
                                {e}
                              </button>
                            ))}
                          </PopoverContent>
                        </Popover>
                        {mine && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" className="size-7" aria-label="Message options">
                                <MoreVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditingId(m.id);
                                  setEditText(m.content);
                                }}
                              >
                                <Pencil className="size-4" /> Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(m.id)}>
                                <Trash2 className="size-4" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    )}
                  </div>
                  {grouped.size > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {[...grouped.entries()].map(([emoji, g]) => (
                        <button
                          key={emoji}
                          type="button"
                          title={g.names.join(", ")}
                          onClick={() => toggleReaction(m.id, emoji)}
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-xs",
                            g.mine ? "border-primary bg-primary/20" : "border-border bg-secondary/60",
                          )}
                        >
                          {emoji} {g.count}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {preview && (
          <div className="flex items-center gap-2 border-t border-border/60 px-3 pt-3">
            <img src={preview} alt="Photo to send" className="size-16 rounded-md object-cover" />
            <Button size="icon" variant="ghost" onClick={() => pickFile(null)} aria-label="Remove photo">
              <X className="size-4" />
            </Button>
          </div>
        )}
        <form onSubmit={send} className="flex gap-2 border-t border-border/60 p-3">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              pickFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          <Button type="button" size="icon" variant="ghost" onClick={() => fileRef.current?.click()} aria-label="Add photo">
            <ImagePlus className="size-4" />
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" size="icon" variant="ghost" aria-label="Add emoji">
                <Smile className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="grid w-64 grid-cols-8 gap-1 p-2">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setText((t) => t + e)}
                  className="rounded-md p-1 text-xl hover:bg-accent"
                >
                  {e}
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Say something…"
            maxLength={1000}
          />
          <Button type="submit" size="icon" disabled={sending || (!text.trim() && !file)} aria-label="Send">
            <Send className="size-4" />
          </Button>
        </form>
      </Card>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this message?</AlertDialogTitle>
            <AlertDialogDescription>It will be removed for everyone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
