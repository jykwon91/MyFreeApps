import type { ClassId } from '../../vendor/simforever/src/game/character/ids';

/** Blizzard's playable class ids. */
export const CLASS_BY_BLIZZARD_ID: ReadonlyMap<number, ClassId> = new Map<number, ClassId>([
  [1, 'warrior'],
  [2, 'paladin'],
  [3, 'hunter'],
  [4, 'rogue'],
  [5, 'priest'],
  [7, 'shaman'],
  [8, 'mage'],
  [9, 'warlock'],
  [11, 'druid'],
]);
