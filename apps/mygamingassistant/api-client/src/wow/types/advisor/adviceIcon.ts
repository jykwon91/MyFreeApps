import type { GuideProfession } from "../../data/professions/professionPicker";

/** The icon a card leads with. */
export type AdviceIcon =
  | { kind: "item"; itemId: number }
  | { kind: "spell"; spell: number }
  | { kind: "profession"; profession: GuideProfession };
