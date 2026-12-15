import { RESIST_SCHOOLS } from '../config/resistFights';
import type { FightKind, ResistFightKind } from '../types/planner/FightKind';
import type { ResistSchool } from '../types/resist/ResistSchool';

export const resistFightKind = (school: ResistSchool): ResistFightKind => `resist_${school}`;

/** The school a fight is the resistance fight of, or null. */
export function schoolOf(fight: FightKind): ResistSchool | null {
  return RESIST_SCHOOLS.find((school) => resistFightKind(school) === fight) ?? null;
}
