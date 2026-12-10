import { BrandName } from "@/components/BrandName";

export function LoadingScreen({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 py-10">
      <div className="relative overflow-hidden rounded-2xl border border-border/60 shadow-xl">
        <BrandName className="p-6 text-center text-2xl sm:text-3xl" />
      </div>
      <div className="flex items-center gap-3">
        <span className="size-2 animate-pulse rounded-full bg-primary" />
        <span className="font-display text-2xl tracking-wide text-foreground">{label}</span>
      </div>
    </div>
  );
}
