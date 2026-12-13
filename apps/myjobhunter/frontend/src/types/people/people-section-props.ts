export interface PeopleSectionProps {
  companyId: string;
  /** Undefined while the company is still loading. */
  companyName: string | undefined;
  /** On an application: splits the list, and new people are saved to it. */
  applicationId?: string;
}
