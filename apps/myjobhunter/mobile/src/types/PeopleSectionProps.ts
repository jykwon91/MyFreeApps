import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface PeopleSectionProps {
  companyId: string;
  /** Null when the company's name isn't known (it failed to load). */
  companyName: string | null;
  /** On an application: splits the list, and new people are saved to it. */
  applicationId?: string;
  /** Undefined until the first load lands. */
  people: readonly Person[] | undefined;
  isError: boolean;
  onRetry: () => Promise<unknown>;
}
