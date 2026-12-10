export function DartIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 3 10.5 13.5" />
      <path d="M21 3h-4.5l-1 3.5" />
      <path d="M21 3v4.5l-3.5 1" />
      <path d="M10.5 13.5 8 12l-4 2 3 1 1 3 2-4z" />
      <circle cx="7" cy="17" r="0.8" />
    </svg>
  );
}
