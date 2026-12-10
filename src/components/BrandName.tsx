export function BrandName({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex min-w-0 flex-col font-display leading-tight text-primary ${className}`}>
      <span>Guinness Drinkers</span>
      <span>Footy Predictor</span>
    </span>
  );
}