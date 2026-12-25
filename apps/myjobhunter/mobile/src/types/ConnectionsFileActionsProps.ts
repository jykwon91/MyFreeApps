import type { ConnectionsImportControls } from "./ConnectionsImportControls";

export interface ConnectionsFileActionsProps {
  controls: ConnectionsImportControls;
  /** The count and date of the import a new file would replace; null when there is none. */
  earlier: { count: number; importedOn: string | null } | null;
  /** Something else on the card is running, so a new import waits. */
  isOtherBusy: boolean;
}
