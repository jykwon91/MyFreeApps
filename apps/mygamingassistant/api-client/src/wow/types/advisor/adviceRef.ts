import type { AdviceIcon } from "./adviceIcon";
import type { RecipeProfession } from "../recipes/recipeProfession";

/** A named thing on a card, shown with its icon and linked. */
export type AdviceRef = { count?: number; note?: string } & (
  | { kind: "item"; id: number; name: string }
  /** `icon` is what the quest gives (a reward item, a taught spell); null when the data names nothing. */
  | { kind: "quest"; id: number; name: string; icon: AdviceIcon | null }
  | { kind: "recipe"; profession: RecipeProfession; spell: number | null; name: string }
);
