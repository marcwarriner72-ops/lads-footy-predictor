import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const SCORES = ["1-1", "2-0", "2-1"] as const;

export function AutoPickSettings({ className }: { className?: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["auto-pick"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const [{ data: p }, { data: locked }] = await Promise.all([
        supabase.from("profiles").select("auto_pick_enabled, auto_pick_score").eq("id", auth.user.id).maybeSingle(),
        supabase.rpc("auto_pick_locked"),
      ]);
      return { userId: auth.user.id, enabled: p?.auto_pick_enabled ?? false, score: p?.auto_pick_score ?? "1-1", locked: !!locked };
    },
    refetchInterval: 60_000,
  });

  const save = async (patch: { auto_pick_enabled?: boolean; auto_pick_score?: string }) => {
    if (!data || data.locked) return;
    const { error } = await supabase.from("profiles").update(patch).eq("id", data.userId);
    if (error) toast.error(error.message.includes("Locked") ? "Locked while Gameweek is in progress" : error.message);
    else toast.success("Auto-pick saved");
    qc.invalidateQueries({ queryKey: ["auto-pick"] });
  };

  if (!data) return null;
  const { enabled, score, locked } = data;

  return (
    <Card className={className ?? "p-4"}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-primary" />
          <h2 className="text-2xl">Auto-Pick Safety Net</h2>
        </div>
        <Switch
          checked={enabled}
          disabled={locked}
          onCheckedChange={(v) => save({ auto_pick_enabled: v })}
          aria-label="Auto-pick on or off"
        />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Forget to predict? We'll enter your default scoreline for you.
      </p>
      <RadioGroup
        value={score}
        disabled={locked}
        onValueChange={(v) => save({ auto_pick_score: v })}
        className="mt-3 flex gap-4"
      >
        {SCORES.map((s) => (
          <div key={s} className="flex items-center gap-2">
            <RadioGroupItem value={s} id={`ap-${s}`} />
            <Label htmlFor={`ap-${s}`} className="data-figure">{s}</Label>
          </div>
        ))}
      </RadioGroup>
      {locked && (
        <p className="mt-3 flex items-center gap-2 text-sm font-medium text-destructive">
          <Lock className="size-4" /> Locked while Gameweek is in progress
        </p>
      )}
    </Card>
  );
}
