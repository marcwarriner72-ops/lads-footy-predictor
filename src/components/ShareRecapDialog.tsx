import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type RecapRow = {
  home: string;
  away: string;
  predicted: string | null; // null = missed
  actual: string;
  points: number;
  joker: boolean;
  autoPick: boolean;
  autoJoker: boolean;
};

type Props = { name: string; gameWeek: number; rows: RecapRow[] };

const W = 1080;
const H = 1920;

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

// Canvas output is a standalone image, so it uses fixed brand colours.
function drawCard({ name, gameWeek, rows }: Props): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0b1d3a");
  bg.addColorStop(1, "#030b18");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const total = rows.reduce((s, r) => s + r.points, 0);
  ctx.textAlign = "center";
  ctx.fillStyle = "#7fb3ff";
  ctx.font = "bold 40px system-ui, sans-serif";
  ctx.fillText("GUINNESS DRINKERS FOOTY PREDICTOR", W / 2, 130, W - 120);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 84px system-ui, sans-serif";
  ctx.fillText(`Gameweek ${gameWeek} Recap`, W / 2, 250);
  ctx.font = "48px system-ui, sans-serif";
  ctx.fillStyle = "#cfe0ff";
  ctx.fillText(fit(ctx, name, W - 120), W / 2, 330);

  ctx.fillStyle = "#ffd34d";
  ctx.font = "bold 190px system-ui, sans-serif";
  ctx.fillText(String(total), W / 2, 530);
  ctx.font = "bold 44px system-ui, sans-serif";
  ctx.fillText("POINTS", W / 2, 590);

  const top = 660;
  const avail = H - top - 140;
  const rowH = Math.min(120, avail / Math.max(rows.length, 1));
  const fs = Math.max(26, Math.min(36, rowH * 0.32));
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.09)";
    ctx.fillRect(60, y, W - 120, rowH - 8);
    const mid = y + (rowH - 8) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${fs}px system-ui, sans-serif`;
    const tag = r.joker ? "🃏 " : "";
    ctx.fillText(fit(ctx, `${tag}${r.home} v ${r.away}`, 560), 90, mid - fs * 0.15);
    ctx.font = `${fs * 0.8}px system-ui, sans-serif`;
    ctx.fillStyle = "#9fb7d9";
    const flags = [r.autoPick && "Auto-Pick", r.autoJoker && "Auto-Joker"].filter(Boolean).join(" · ");
    ctx.fillText(
      `You ${r.predicted ?? "X–X"}  ·  FT ${r.actual}${flags ? "  ·  " + flags : ""}`,
      90,
      mid + fs * 0.85,
    );
    ctx.textAlign = "right";
    ctx.font = `bold ${fs * 1.3}px system-ui, sans-serif`;
    ctx.fillStyle = r.points > 0 ? "#5ee38a" : "#8a97ab";
    ctx.fillText(`${r.points} pts`, W - 90, mid + fs * 0.4);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = "#7fb3ff";
  ctx.font = "34px system-ui, sans-serif";
  ctx.fillText("theladsfootypredictor.lovable.app", W / 2, H - 70);
  return c;
}

export function recapText({ name, gameWeek, rows }: Props) {
  const total = rows.reduce((s, r) => s + r.points, 0);
  const lines = rows.map((r) => {
    const flags = [r.joker && "🃏 Joker", r.autoPick && "Auto-Pick", r.autoJoker && "Auto-Joker"].filter(Boolean);
    return `${r.home} v ${r.away}: you ${r.predicted ?? "X–X"}, FT ${r.actual} → ${r.points} pts${flags.length ? ` (${flags.join(", ")})` : ""}`;
  });
  return `⚽ ${name} — Gameweek ${gameWeek} recap: ${total} pts\n\n${lines.join("\n")}\n\nGuinness Drinkers Footy Predictor`;
}

export function ShareRecapDialog(props: Props) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);

  useEffect(() => {
    if (!open) return;
    const canvas = drawCard(props);
    let objectUrl: string | null = null;
    canvas.toBlob((b) => {
      if (!b) return;
      objectUrl = URL.createObjectURL(b);
      setBlob(b);
      setUrl(objectUrl);
    }, "image/png");
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fileName = `gameweek-${props.gameWeek}-recap.png`;
  const text = recapText(props);

  const share = async () => {
    if (!blob) return;
    const file = new File([blob], fileName, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  const download = () => {
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Summary copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Share2 className="mr-1 size-4" /> Share Weekend Recap
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Gameweek {props.gameWeek} recap</DialogTitle>
          <DialogDescription>Share your weekend with the league.</DialogDescription>
        </DialogHeader>
        <div className="mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-xl border border-border bg-muted">
          {url && <img src={url} alt={`Gameweek ${props.gameWeek} recap card`} className="size-full object-cover" />}
        </div>
        <div className="grid gap-2">
          <Button onClick={share} disabled={!blob}>
            <Share2 className="mr-1 size-4" /> Share to WhatsApp
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={download} disabled={!url}>
              <Download className="mr-1 size-4" /> Download Image
            </Button>
            <Button variant="outline" onClick={copy}>
              <Copy className="mr-1 size-4" /> Copy Text Summary
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
