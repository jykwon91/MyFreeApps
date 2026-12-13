import type { RecipeProfession } from "../recipes/recipeProfession";

/** A named thing on a card, shown with its icon and linked. */
export type AdviceRef = { count?: number; note?: string } & (
  | { kind: "item"; id: number; name: string }
  /** `itemId` is the reward its icon comes from. */
  | { kind: "quest"; id: number; name: string; itemId: number | null }
  | { kind: "recipe"; profession: RecipeProfession; spell: number | null; name: string }
);
