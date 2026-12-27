import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";

export interface OutreachSentPromptProps {
  /** The status the message being sent moves them to. */
  status: PersonStatus;
  /** Saves that status: resolves with the saved person, rejects with why it wasn't. */
  onMark: (status: PersonStatus) => Promise<Person>;
  onMarked: () => void;
}
