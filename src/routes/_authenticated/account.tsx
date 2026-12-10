import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bell, ExternalLink, Send, Upload } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { AutoPickSettings } from "@/components/AutoPickSettings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { useCurrentUser } from "@/hooks/useSession";
import { signAvatarUrls, initials } from "@/lib/avatars";
import { DartIcon } from "@/components/DartIcon";


export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [
      { title: "Your account — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "Change your team name and find links to the major bookmakers." },
      { property: "og:title", content: "Your account — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "Change your team name and find links to the major bookmakers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

const bookies = [
  { name: "Paddy Power", url: "https://www.paddypower.com" },
  { name: "Sky Bet", url: "https://www.skybet.com" },
  { name: "William Hill", url: "https://www.williamhill.com" },
  { name: "bet365", url: "https://www.bet365.com" },
  { name: "Unibet", url: "https://www.unibet.co.uk" },
];

const apps = [
  { name: "Fantasy Premier League", url: "https://fantasy.premierleague.com", dart: false },
  { name: "Darts Predictor", url: "https://dart-score-champ.lovable.app", dart: true },
  { name: "Turf Triumphs Chat", url: "https://turf-triumphs-chat.lovable.app/", dart: false },
  { name: "FlashScore", url: "https://www.flashscore.com", dart: false },
];


const clubs = [
  { name: "Middlesbrough FC", url: "https://www.mfc.co.uk" },
  { name: "Sunderland AFC", url: "https://www.safc.com" },
  { name: "Hartlepool United FC", url: "https://www.hartlepoolunited.co.uk" },
];


function AccountPage() {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { data: profile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const { data } = await supabase
        .from("profiles")
        .select("display_name, avatar_url, reminders_enabled")
        .eq("id", auth.user.id)
        .maybeSingle();
      return data;
    },
  });

  const { data: avatarSrc } = useQuery({
    queryKey: ["my-avatar", profile?.avatar_url],
    enabled: !!profile?.avatar_url,
    // Signed links last a week, so keep the photo cached across page moves.
    staleTime: 1000 * 60 * 60 * 6,
    gcTime: 1000 * 60 * 60 * 24,
    queryFn: async () => {
      const map = await signAvatarUrls([profile?.avatar_url]);
      return map.get(profile!.avatar_url!) ?? null;
    },
  });


  async function uploadAvatar(file: File) {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
      return;
    }
    setUploading(true);
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) {
      setUploading(false);
      toast.error(upErr.message);
      return;
    }
    const { error } = await supabase.from("profiles").update({ avatar_url: path }).eq("id", user.id);
    setUploading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Profile photo updated");
    queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    queryClient.invalidateQueries({ queryKey: ["profiles"] });
  }

  useEffect(() => {
    if (profile?.display_name) setName(profile.display_name);
  }, [profile?.display_name]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      toast.error("Team name needs at least 2 characters");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: trimmed })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Team name updated");
    queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    queryClient.invalidateQueries({ queryKey: ["league-table"] });
    queryClient.invalidateQueries({ queryKey: ["game-week-table"] });
  }

  async function setReminders(enabled: boolean) {
    if (!user) return;
    const { error } = await supabase
      .from("profiles")
      .update({ reminders_enabled: enabled })
      .eq("id", user.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    queryClient.invalidateQueries({ queryKey: ["deadline-reminder"] });
    toast.success(enabled ? "Reminders on" : "Reminders off");
  }

  async function enableBrowserAlerts() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast.error("This browser doesn't support alerts");
      return;
    }
    const result = await Notification.requestPermission();
    if (result === "granted") toast.success("Browser alerts enabled");
    else toast.error("Alerts blocked — enable them in your browser settings");
  }

  return (
    <AppShell>
      <h1 className="text-4xl text-foreground">Your account</h1>

      <AutoPickSettings className="mt-6 max-w-md p-4" />

      <Card className="mt-6 max-w-md p-4">
        <h2 className="text-2xl">Profile photo</h2>
        <p className="mt-1 text-sm text-muted-foreground">Used next to your messages in chat.</p>
        <div className="mt-4 flex items-center gap-4">
          <Avatar className="size-16">
            {avatarSrc && <AvatarImage src={avatarSrc} alt="Your profile photo" />}
            <AvatarFallback>{initials(profile?.display_name)}</AvatarFallback>
          </Avatar>
          <div>
            <input
              id="avatar"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadAvatar(file);
                e.target.value = "";
              }}
            />
            <Button asChild variant="secondary" size="sm" disabled={uploading}>
              <label htmlFor="avatar" className="cursor-pointer">
                <Upload className="mr-1 size-3.5" />
                {uploading ? "Uploading…" : "Upload photo"}
              </label>
            </Button>
          </div>
          <div className="ml-auto">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Your profile photo"
                className="size-24 rounded-lg border border-border/60 object-cover"
              />
            ) : (
              <div className="flex size-24 items-center justify-center rounded-lg border border-dashed border-border/60 text-xs text-muted-foreground">
                No photo
              </div>
            )}
          </div>
        </div>
      </Card>

      <Card className="mt-6 max-w-md p-4">
        <h2 className="text-2xl">Team name</h2>
        <form onSubmit={save} className="mt-4 space-y-3">
          <div className="space-y-1">
            <Label htmlFor="name">Shown on the league table and in chat</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </div>
          <Button type="submit" disabled={saving}>
            Save
          </Button>
        </form>
      </Card>

      <Card className="mt-6 p-4">
        <h2 className="text-2xl">Bookmakers</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Check the odds before you pick. 18+ · Please gamble responsibly.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {bookies.map((b) => (
            <Button key={b.name} asChild variant="secondary" size="sm">
              <a href={b.url} target="_blank" rel="noopener noreferrer">
                {b.name}
                <ExternalLink className="ml-1 size-3.5" />
              </a>
            </Button>
          ))}
        </div>
      </Card>

      <Card className="mt-6 p-4">
        <h2 className="text-2xl">Clubs</h2>
        <p className="mt-1 text-sm text-muted-foreground">Official sites for the local sides.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {clubs.map((c) => (
            <Button key={c.name} asChild variant="secondary" size="sm">
              <a href={c.url} target="_blank" rel="noopener noreferrer">
                {c.name}
                <ExternalLink className="ml-1 size-3.5" />
              </a>
            </Button>
          ))}
        </div>
      </Card>

      <Card className="mt-6 p-4">
        <h2 className="text-2xl">More games</h2>
        <p className="mt-1 text-sm text-muted-foreground">Shortcuts to our other picks.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {apps.map((a) => (
            <Button key={a.name} asChild variant="secondary" size="sm">
              <a href={a.url} target="_blank" rel="noopener noreferrer">
                {a.dart && <DartIcon className="mr-1 size-4 text-accent" />}
                {a.name}
                <ExternalLink className="ml-1 size-3.5" />
              </a>
            </Button>
          ))}

        </div>
      </Card>

      <FeedbackCard userId={user?.id} />
    </AppShell>
  );
}

function FeedbackCard({ userId }: { userId: string | undefined }) {
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    const trimmed = message.trim();
    if (trimmed.length < 5) {
      toast.error("Tell us a little more");
      return;
    }
    if (trimmed.length > 2000) {
      toast.error("Keep it under 2000 characters");
      return;
    }
    const contact = email.trim();
    if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
      toast.error("That email doesn't look right");
      return;
    }
    setSending(true);
    const { error } = await supabase
      .from("feedback")
      .insert({ user_id: userId, message: trimmed, contact_email: contact || null });
    setSending(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setMessage("");
    toast.success("Thanks — your suggestion has been sent");
  }

  return (
    <Card className="mt-6 max-w-md p-4">
      <h2 className="text-2xl">Suggestions</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Anything you'd like to see in Guinness Drinkers Footy Predictor? Send it straight to the admin.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="space-y-1">
          <Label htmlFor="feedback">Your suggestion</Label>
          <Textarea
            id="feedback"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={2000}
            rows={4}
            placeholder="I'd love to see…"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="feedback-email">Email (optional, if you'd like a reply)</Label>
          <Input
            id="feedback-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={255}
          />
        </div>
        <Button type="submit" disabled={sending}>
          <Send className="mr-1 size-3.5" />
          Send suggestion
        </Button>
      </form>
    </Card>
  );
}
