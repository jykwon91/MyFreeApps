import type { ItemRef } from "../itemRef";

/** One piece of a farm card's line: words, an item (drawn with its icon), or what the auction house pays. */
export type FarmPart =
  | { kind: "text"; text: string; strong?: boolean }
  | { kind: "item"; item: ItemRef; strong?: boolean }
  /** Copper an hour at the auction house; undefined = nobody is selling it, never 0. */
  | { kind: "auction"; copper: number | undefined };
