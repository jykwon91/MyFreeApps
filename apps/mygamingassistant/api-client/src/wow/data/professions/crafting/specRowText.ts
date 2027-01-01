/** Copy for the specialization fork row of a leveling route. */
export const SPEC_ROW_TEXT = {
  heading: (forkAt: number) => `At ${forkAt}: choose a specialization`,
  needsLevel: (level: number) => `(Classic: needs level ${level})`,
  questLead: "Classic quest",
  yourChoice: "Your choice",
  handIn: "Hand in:",
} as const;
