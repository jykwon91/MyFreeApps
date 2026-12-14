/**
 * The raid boss every fight is against: a level-63 boss the engine gives no creature type, standing
 * in no zone. A bonus against a creature type or in a kind of area therefore never applies, and each
 * line that has one says so with the result.
 */
export const DEFAULT_TARGET = 'the simulated raid boss, which has no creature type and stands in no zone';

export function notAgainstTheBoss(creatures: string): string {
  return `does not apply: the bonus is against ${creatures}, and ${DEFAULT_TARGET}`;
}

export function notInTheBossZone(areas: string): string {
  return `does not apply: the bonus is in ${areas}, and ${DEFAULT_TARGET}`;
}
