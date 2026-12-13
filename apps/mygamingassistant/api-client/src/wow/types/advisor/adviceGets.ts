import type { ClientItem } from "../clientItem";

/** The item the card gets you, shown with its stats and effect text. */
export interface AdviceGets {
  /** "You get", "You make". */
  label: string;
  itemId: number;
  name: string;
  item?: ClientItem;
}
