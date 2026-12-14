import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface PersonDraftDialogProps {
  person: Person;
  onClose: () => void;
}
