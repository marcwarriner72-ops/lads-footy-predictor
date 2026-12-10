import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Settings, Timer, Volume2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/useSession";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { useEnableReminders } from "@/components/EnableRemindersButton";
import { onSoundsChange, playWhistle, setSoundsEnabled, soundsEnabled } from "@/lib/sounds";

export function QuickSettings() {
  const { data: user } = useCurrentUser();
  const qc = useQueryClient();
  const { run, busy, error: reminderError } = useEnableReminders();
  const [saving, setSaving] = useState(false);
  const [sounds, setSounds] = useState(false);
  useEffect(() => { setSounds(soundsEnabled()); return onSoundsChange(() => setSounds(soundsEnabled())); }, []);

  const { data } = useQuery({
    queryKey: ["quick-settings", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user) return { nudge: true, match: false };
      const [{ data: p }, { count }] = await Promise.all([
        supabase.from("profiles").select("reminders_enabled").eq("id", user.id).maybeSingle(),
        supabase.from("push_tokens").select("token", { count: "exact", head: true }).eq("user_id", user.id),
      ]);
      return { nudge: p?.reminders_enabled ?? true, match: (count ?? 0) > 0 };
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["quick-settings"] });
    qc.invalidateQueries({ queryKey: ["fixtures", "deadline-reminder"] });
  };

  async function setNudge(v: boolean) {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ reminders_enabled: v }).eq("id", user.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    refresh();
  }

  async function setMatch(v: boolean) {
    if (!user) return;
    if (v) {
      await run();
    } else {
      const { error } = await supabase.from("push_tokens").delete().eq("user_id", user.id);
      if (error) { toast.error(error.message); return; }
      toast.success("Match reminders off");
    }
    refresh();
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Quick settings" className="text-foreground">
          <Settings className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-4">
        <h3 className="text-xl font-bold uppercase tracking-wide">Quick Settings</h3>
        <div className="mt-3 divide-y divide-border">
          <label className="flex items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-3 text-sm font-semibold">
              <Bell className="size-5 text-primary" /> Nudge reminders
            </span>
            <Switch checked={data?.nudge ?? true} disabled={saving} onCheckedChange={(v) => void setNudge(v)} />
          </label>
          <label className="flex items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-3 text-sm font-semibold">
              <Timer className="size-5 text-destructive" /> Match reminders
            </span>
            <Switch checked={data?.match ?? false} disabled={busy} onCheckedChange={(v) => void setMatch(v)} />
          </label>
          {reminderError && <p role="alert" className="py-2 text-xs text-destructive">{reminderError}</p>}
          <label className="flex items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-3 text-sm font-semibold">
              <Volume2 className="size-5 text-primary" /> Stadium Sounds
            </span>
            <Switch checked={sounds} onCheckedChange={(v) => { setSoundsEnabled(v); if (v) playWhistle(); }} />
          </label>
        </div>
        <p className="pt-1 text-xs text-muted-foreground">Sounds: Vidiprinter typing and a whistle at kick-off.</p>
      </PopoverContent>
    </Popover>
  );
}
