import type { RunInputs } from '../planner/RunInputs';
import type { CacheMember } from './CacheMember';
import type { MemberSubmission } from './MemberSubmission';
import type { SubmissionResponse } from './SubmissionResponse';

export interface SimApi {
  /** The members to simulate and who knows which recipe. */
  inputs(): Promise<RunInputs>;
  cache(): Promise<readonly CacheMember[]>;
  post(submission: MemberSubmission): Promise<SubmissionResponse>;
}
