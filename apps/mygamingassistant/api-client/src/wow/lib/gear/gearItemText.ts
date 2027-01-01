import { GEAR_COPY } from "../../data/gear/gearCopy";

/** "Req. level 12 · get it from level 20", or "Probably from about level 20" where nothing says what level it is for. */
export function gearLevelLabel(requiredLevel: number, availableFrom: number, estimated: boolean): string {
  if (estimated) return GEAR_COPY.probablyFrom(availableFrom);
  const required = requiredLevel > 0 ? GEAR_COPY.requiredLevel(requiredLevel) : GEAR_COPY.noLevelRequirement;
  return availableFrom > requiredLevel ? GEAR_COPY.getItFrom(required, availableFrom) : required;
}

/** What the footnote says about leveling: the weighting (unless a playstyle's own) and the items left out. */
export function gearLevelingNote(levelingWeights: boolean, unknownLevelCount: number): string {
  return `${levelingWeights ? GEAR_COPY.levelingWeights : ""}${unknownLevelCount > 0 ? GEAR_COPY.unknownLevelLeftOut(unknownLevelCount) : ""}`;
}
