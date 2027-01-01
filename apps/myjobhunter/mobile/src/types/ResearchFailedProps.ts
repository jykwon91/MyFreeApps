import type { ResearchRunFailure } from "@myjobhunter/api-client/types/company/research-run-failure";

export interface ResearchFailedProps {
  failure: ResearchRunFailure | null;
  isRunning: boolean;
  /** False for a user outside private testing: Try again gives way to a notice. */
  canRun: boolean;
  onRun: () => Promise<void>;
}
