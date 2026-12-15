import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { RESIST_SCHOOLS } from '../config/resistFights';
import { applyCandidate } from '../planner/applyCandidate';
import type { Candidate } from '../types/planner/Candidate';
import type { ResistCandidates } from '../types/resist/ResistCandidates';
import { wornResistance } from './wornResistances';

/**
 * Per school, the member's changes that raise their resistance to it: the only ones its fight judges. A school
 * with none is left out, so its fight isn't run.
 */
export function resistCandidates(profile: CharacterProfile, candidates: readonly Candidate[]): ResistCandidates[] {
  const after = candidates.map((candidate) => applyCandidate(profile, candidate).profile);
  return RESIST_SCHOOLS.map((school) => {
    const worn = wornResistance(profile, school);
    return {
      school,
      worn,
      candidates: candidates.filter((_, i) => wornResistance(after[i], school) > worn),
    };
  }).filter((entry) => entry.candidates.length > 0);
}

/** The member's resistance to the school with a change made. */
export const resistanceWith = (profile: CharacterProfile, candidate: Candidate, school: ResistCandidates['school']) =>
  wornResistance(applyCandidate(profile, candidate).profile, school);
