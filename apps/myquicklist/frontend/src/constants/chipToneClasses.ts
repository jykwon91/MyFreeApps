import type { ChipTone } from "@myquicklist/api-client/types/entry/chip-tone";

/** A chip's colours. None is red: an unsorted note is waiting on a choice, not broken. */
export const CHIP_TONE_CLASSES: Readonly<Record<ChipTone, string>> = {
  pending: "bg-muted text-muted-foreground animate-pulse motion-reduce:animate-none",
  filed: "bg-primary/10 text-primary",
  unsorted: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
  stalled: "bg-muted text-muted-foreground",
  // Only the phone keeps notes to send later; the web never shows this.
  queued: "bg-muted text-muted-foreground",
};
