import { useEffect, useState } from "react";
import { Palette, Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const KEY = "the-lads-palette";
const PALETTES = [
  { id: "blue", label: "Blue & White", swatch: "oklch(0.55 0.18 254)" },
  { id: "claret", label: "Claret & Gold", swatch: "oklch(0.45 0.16 10)" },
  { id: "green", label: "Green & White", swatch: "oklch(0.5 0.13 150)" },
  { id: "red", label: "Red & Black", swatch: "oklch(0.55 0.2 27)" },
  { id: "purple", label: "Purple & Teal", swatch: "oklch(0.5 0.18 300)" },
];

export function PalettePicker() {
  const [palette, setPalette] = useState("blue");
  useEffect(() => {
    setPalette(localStorage.getItem(KEY) ?? "blue");
  }, []);

  function choose(id: string) {
    setPalette(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {}
    if (id === "blue") delete document.documentElement.dataset["palette"];
    else document.documentElement.dataset["palette"] = id;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Theme colour" title="Theme colour" className="text-foreground">
          <Palette className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Theme colour</DropdownMenuLabel>
        {PALETTES.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => choose(p.id)} className="gap-2 font-semibold">
            <span className="size-4 rounded-full border border-border" style={{ background: p.swatch }} />
            {p.label}
            {palette === p.id && <Check className="ml-auto size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
