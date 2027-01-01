import type { ConnectionsImportStep } from "./ConnectionsImportStep";

export interface ConnectionsImportControls {
  step: ConnectionsImportStep;
  /** Why the last file wasn't imported, in words to show beside the file's buttons. Null when there is nothing to say. */
  problem: string | null;
  /** How many lines of the last file this visit imported were left out; zero or null when none. */
  skipped: number | null;
  isPicking: boolean;
  /** True from the first tap until the picker closes or the import settles, so no button can start a second one. */
  isBusy: boolean;
  /** Opens the file picker and checks the file; with an earlier import to replace it waits for `confirm`, else it sends. */
  pick: () => Promise<void>;
  /** Sends the file waiting for the go-ahead, or the kept one again. */
  confirm: () => Promise<void>;
  /** Lets go of the waiting or kept file. */
  cancel: () => void;
}
