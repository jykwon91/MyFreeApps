import type { SimMember } from '../SimMember';
import type { GuildMemberRecipes } from './GuildMemberRecipes';

export interface RunInputs {
  readonly members: readonly SimMember[];
  /** Passed through: members the export couldn't read. */
  readonly unavailable: readonly unknown[];
  readonly guild: readonly GuildMemberRecipes[];
}
