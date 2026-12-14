import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface FollowUpSheetProps {
  person: Person;
  onClose: () => void;
}
