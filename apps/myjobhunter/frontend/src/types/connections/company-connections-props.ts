export interface CompanyConnectionsProps {
  companyId: string;
  companyName: string | undefined;
  /** Set on an application, so someone tracked from there is linked to it. */
  applicationId: string | undefined;
}
