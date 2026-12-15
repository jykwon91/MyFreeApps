import type { Candidate } from '../types/planner/Candidate';

/**
 * What a candidate is, for the website and the ranking: the item, or the enchanting recipe. Not the
 * enchant: two recipes can put on the same one (the client's Weapon Damage +4 is both Minor Impact and
 * Greater Striking), and each is its own craft, with its own crafters.
 */
export const candidateId = (candidate: Candidate): number =>
  candidate.kind === 'item' ? candidate.itemId : candidate.spell;
