/** "You're capped at 75.": the first line of the capped banner. */
export function cappedTitle(cap: number): string {
  return `You're capped at ${cap}.`;
}

/** "Train Journeyman at Magar (Orgrimmar); the Junior trainer can't teach it." */
export function cappedBody(next: string, trainer: string, where: string): string {
  return `Train ${next} at ${trainer} (${where}); the Junior trainer can't teach it.`;
}
