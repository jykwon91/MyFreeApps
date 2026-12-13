import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonDialogTarget } from "./person-dialog-target";

export interface PersonDialogProps {
  target: PersonDialogTarget;
  companyId: string;
  applicationId: string | undefined;
  onClose: () => void;
  /** Switches the dialog to someone already saved with the same LinkedIn profile. */
  onOpenExisting: (person: Person) => void;
}
