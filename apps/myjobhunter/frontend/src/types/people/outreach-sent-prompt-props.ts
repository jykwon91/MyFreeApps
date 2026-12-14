import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";

export interface OutreachSentPromptProps {
  personId: string;
  /** The status the message being sent moves them to. */
  status: PersonStatus;
  onMarked: () => void;
}
