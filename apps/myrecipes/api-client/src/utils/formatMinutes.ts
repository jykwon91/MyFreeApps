/** "45 min", "1 hr", "1 hr 30 min": a length of time as a cook reads it, not as a bare count of minutes. Zero is "0 min". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `${hours} hr`;
  return `${hours} hr ${rest} min`;
}
