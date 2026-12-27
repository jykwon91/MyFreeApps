export interface CompanyConnectionsProps {
  companyId: string;
  /** Null when the company's name isn't known (it failed to load). */
  companyName: string | null;
  /** On an application: a tracked connection is saved to it. */
  applicationId?: string;
}
