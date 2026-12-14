import type { LinkedInConnection } from "@myjobhunter/api-client/types/linkedin-connection/linkedin-connection";

export interface CompanyConnectionRowProps {
  connection: LinkedInConnection;
  companyId: string;
  applicationId: string | undefined;
}
