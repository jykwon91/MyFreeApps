import type { CharacterItem } from "./characterItem";

/** What one paper-doll socket holds: the item, nothing, or the off hand a two-hander fills. */
export type SlotContent =
  | { kind: "item"; item: CharacterItem }
  | { kind: "empty" }
  | { kind: "two_hand" };
