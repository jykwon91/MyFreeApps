import type { ClassId } from '../../vendor/simforever/src/game/character/ids';
import type { Mapped } from '../types/Mapped';
import type { SimTalentPick } from '../types/SimTalentPick';
import { ENGINE_TALENT_BY_ID } from './talentMap';

export function mapTalents(
  picks: readonly SimTalentPick[] | null,
  characterClass: ClassId,
): Mapped<Record<string, number>> {
  const value: Record<string, number> = {};
  if (picks === null) return { value, reasons: ['talents are not known'] };
  if (picks.length === 0) return { value, reasons: ['no talent points are spent'] };
  const reasons: string[] = [];
  for (const pick of picks) {
    const talent = ENGINE_TALENT_BY_ID.get(pick.id);
    if (!talent || talent.characterClass !== characterClass) {
      reasons.push(`talent ${pick.id} is not in the ${characterClass} talent data`);
    } else if (pick.rank < 1 || pick.rank > talent.maxRank) {
      reasons.push(`talent ${talent.sourceName} has rank ${pick.rank}; the sim's ${talent.name} has ${talent.maxRank}`);
    } else {
      value[talent.id] = pick.rank;
    }
  }
  return { value, reasons };
}
