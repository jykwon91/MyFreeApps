/** A member with no talent points spent is simulated with a preset's talents, and says so. */
export const untalentedAssumption = (presetLabel: string): string =>
  `No talent points are spent, so the talents are the ${presetLabel} preset's.`;
