import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface PersonSheetProps {
  companyId: string;
  applicationId: string | undefined;
  /** Whom to edit; null adds someone new. */
  person: Person | null;
  onClose: () => void;
}
