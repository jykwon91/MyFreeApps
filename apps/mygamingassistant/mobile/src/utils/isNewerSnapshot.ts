/** Whether Blizzard's snapshot time `incoming` is one to keep over the `kept` one: different, and not an older one served late. */
export function isNewerSnapshot(incoming: string | null, kept: string | null): boolean {
  if (incoming === null || incoming === kept) return false;
  if (kept === null) return true;
  const [newTime, keptTime] = [Date.parse(incoming), Date.parse(kept)];
  return Number.isNaN(newTime) || Number.isNaN(keptTime) || newTime > keptTime;
}
