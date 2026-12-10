import { cn } from "@/lib/utils";

/** Stable hue per club name so each side keeps the same crest colour everywhere. */
function hueFor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

function initials(name: string) {
  const words = name.replace(/[^a-zA-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
}

export function TeamCrest({
  name,
  src,
  className,
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  const hue = hueFor(name);

  return (
    <span
      aria-hidden
      title={name}
      className={cn(
        "relative inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full",
        "border border-border/70 text-[11px] font-bold tracking-tight text-foreground",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_8px_-4px_rgba(0,0,0,0.8)]",
        className,
      )}
      style={
        src
          ? undefined
          : {
              backgroundImage: `linear-gradient(150deg, oklch(0.55 0.16 ${hue}) 0%, oklch(0.32 0.1 ${(hue + 40) % 360}) 100%)`,
            }
      }
    >
      {src ? (
        <img src={src} alt="" loading="lazy" className="size-full object-contain p-0.5" />
      ) : (
        initials(name)
      )}
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-full bg-white/15" />
    </span>
  );
}
