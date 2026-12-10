import { Link } from "@tanstack/react-router";

export function CheltenhamBar() {
  return (
    <Link
      to="/cheltenham"
      className="block bg-accent py-2 text-center text-xs font-bold uppercase tracking-[0.2em] text-accent-foreground transition-opacity hover:opacity-90"
    >
      🏇 Cheltenham 2027 — Gold Cup countdown
    </Link>
  );
}
