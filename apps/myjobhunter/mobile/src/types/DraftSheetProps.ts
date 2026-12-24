import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";
import type { StatusChangeResult } from "./StatusChangeResult";

export interface DraftSheetProps {
  /** As they were when the sheet opened. */
  person: Person;
  /** The company whose list opened the sheet, or undefined for the full People list: the cached list the sheet reads them from. */
  companyId?: string;
  onClose: () => void;
  /** Saves the status through the screen's own save, so its toast, Undo and "saving" state are the one every status change has. Given the person as they are now. */
  onMarkSent: (person: Person, status: PersonStatus) => Promise<StatusChangeResult>;
}
