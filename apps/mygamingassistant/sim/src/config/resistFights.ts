/**
 * The resistance fights, from the file the website describes them with, so the two can't disagree.
 * Each number's source is in the file.
 */
import data from '../../../api-client/src/wow/data/guild/resistFights.json';
import type { ResistFight } from '../../../api-client/src/wow/types/guild/sim/resistFight';
import type { ResistFights } from '../../../api-client/src/wow/types/guild/sim/resistFights';
import type { ResistSchool } from '../types/resist/ResistSchool';

export const RESIST_FIGHTS: readonly ResistFight[] = (data as ResistFights).schools;

export const RESIST_SCHOOLS: readonly ResistSchool[] = RESIST_FIGHTS.map((fight) => fight.school);

export function resistFight(school: ResistSchool): ResistFight {
  const fight = RESIST_FIGHTS.find((candidate) => candidate.school === school);
  if (!fight) throw new Error(`no resistance fight for ${school}`);
  return fight;
}

/** "+15 Fire Resistance", "+5 All Resistances": a worn line the resistance fights read. */
export const RESISTANCE_LINE = /^\+(\d+) (All|Fire|Frost|Nature|Shadow|Arcane|Holy) Resistances?\.?$/;
