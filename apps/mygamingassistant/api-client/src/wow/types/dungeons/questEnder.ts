import type { Sided } from "../npcs/sided";

/** Who (or what) takes a quest back (Classic data). */
export interface QuestEnder extends Sided {
  name: string;
}
