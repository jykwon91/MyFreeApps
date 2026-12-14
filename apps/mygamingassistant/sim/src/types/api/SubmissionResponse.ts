export interface SubmissionResponse {
  readonly computed: number;
  readonly unchanged: number;
  readonly removed: number;
  readonly stale_members: number;
}
