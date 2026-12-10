import { useState } from "react";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";

import { Button } from "@/components/ui/button";
import { enablePush, pushErrorMessage, pushMessages } from "@/lib/push";
import { registerPushToken } from "@/lib/push.functions";

export function useEnableReminders() {
  const save = useServerFn(registerPushToken);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(): Promise<boolean> {
    setBusy(true);
    setError(null);
    let registeringDevice = true;
    try {
      const r = await enablePush();
      if (r.status !== "registered") {
        setError(pushMessages[r.status]);
        toast.error(pushMessages[r.status], { duration: 10000 });
        return false;
      }
      registeringDevice = false;
      await save({ data: { token: r.token } });
      toast.success("Reminders on — we'll alert you 1 hour before each game week");
      return true;
    } catch (e) {
      const message = registeringDevice ? pushErrorMessage(e) :
        "Your device allowed notifications, but we couldn't save Match reminders. Check your connection and sign in again before retrying.";
      setError(message);
      toast.error(message, { duration: 10000 });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error };
}

export function EnableRemindersButton({ onDone }: { onDone?: () => void }) {
  const { run, busy } = useEnableReminders();
  return (
    <Button size="sm" disabled={busy} onClick={() => void run().then((ok) => ok && onDone?.())}>
      <BellRing className="mr-1 size-3.5" />
      {busy ? "Enabling…" : "Enable Reminders"}
    </Button>
  );
}
