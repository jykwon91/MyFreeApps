import type { SimItem } from './SimItem';
import type { SimTalentPick } from './SimTalentPick';

/** A level-60 member from GET /wow/sim-export/members (the fields a profile is built from). */
export interface SimMember {
  readonly slug: string;
  readonly class_id: number;
  readonly race: string;
  readonly level: number;
  /** null = not known; empty = no points spent. */
  readonly talents: readonly SimTalentPick[] | null;
  readonly items: readonly SimItem[];
  readonly sheet_hash: string;
}
