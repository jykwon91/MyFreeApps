import type { ChipAction } from "./chip-action";
import type { ChipTone } from "./chip-tone";

/** What a note's chip says (it opens the move menu) and the action beside it, if any. */
export interface EntryChip {
  label: string;
  tone: ChipTone;
  action: ChipAction | null;
}
