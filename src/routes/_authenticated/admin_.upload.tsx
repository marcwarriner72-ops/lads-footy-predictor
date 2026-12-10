import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useIsAdmin } from "@/hooks/useSession";
import { parseFixturesCsv, type CsvFixture } from "@/lib/fixtures-csv";

export const Route = createFileRoute("/_authenticated/admin_/upload")({
  head: () => ({
    meta: [
      { title: "Upload fixtures — Guinness Drinkers Footy Predictor" },
      { name: "description", content: "Admin fixture CSV upload." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Upload fixtures — Guinness Drinkers Footy Predictor" },
      { property: "og:description", content: "Admin fixture CSV upload." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: UploadPage,
});

function UploadPage() {
  const isAdmin = useIsAdmin();
  const qc = useQueryClient();
  const [rows, setRows] = useState<CsvFixture[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isAdmin) {
    return (
      <AppShell>
        <p className="py-10 text-center font-semibold">Admins only.</p>
      </AppShell>
    );
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    setFileName(f.name);
    const res = parseFixturesCsv(await f.text());
    setRows(res.rows);
    setErrors(res.errors);
  }

  async function save() {
    setBusy(true);
    const { error } = await supabase.from("fixtures").insert(rows);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${rows.length} fixtures added`);
    setRows([]);
    setFileName("");
    qc.invalidateQueries();
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-4 py-4">
        <h1 className="text-2xl font-bold">Upload fixtures (CSV)</h1>
        <Button variant="outline" asChild><Link to="/admin/select-fixtures">Review weekend & select 10</Link></Button>
        <Button variant="outline" asChild><a href="/fixtures-template.csv" download>Download CSV template</a></Button>
        <Card className="space-y-3 p-5">
          <p className="text-sm text-muted-foreground">
            Columns: <b>home_team, away_team, match_date, kickoff_time, tier</b>. Optional:
            league_name, game_week. Dates as 2026-11-07 or 07/11/2026, times as 15:00 (UK time).
          </p>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-6 font-semibold hover:bg-muted">
            <Upload className="h-5 w-5" />
            {fileName || "Choose a CSV file"}
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
          {errors.length > 0 && (
            <ul className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}
        </Card>
        {rows.length > 0 && (
          <Card className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <p className="font-semibold">{rows.length} matches ready</p>
              <Button onClick={save} disabled={busy}>
                {busy ? "Adding…" : "Add to fixtures"}
              </Button>
            </div>
            <ul className="divide-y divide-border text-sm">
              {rows.map((r, i) => (
                <li key={i} className="flex justify-between gap-2 py-2">
                  <span className="font-semibold">{r.home_team} v {r.away_team}</span>
                  <span className="text-muted-foreground">
                    {new Date(r.kickoff).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" })}
                    {r.tier ? ` · ${r.tier}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
