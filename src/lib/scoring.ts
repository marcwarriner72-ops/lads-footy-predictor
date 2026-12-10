export function scorePrediction(
  predHome: number,
  predAway: number,
  actualHome: number,
  actualAway: number,
): number {
  if (predHome === actualHome && predAway === actualAway) return 5;
  if (Math.sign(predHome - predAway) === Math.sign(actualHome - actualAway)) return 3;
  if (predHome === actualHome || predAway === actualAway) return 1;
  return 0;
}
