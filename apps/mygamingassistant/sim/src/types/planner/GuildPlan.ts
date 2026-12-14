import type { MemberPlan } from './MemberPlan';
import type { Unsimulatable } from './Unsimulatable';

export interface GuildPlan {
  readonly members: readonly MemberPlan[];
  /** Things the guild can make that no result counts. */
  readonly unsimulatable: readonly Unsimulatable[];
}
