/** Which sync job to read: GET /sources/{sourceId}/sync-jobs/{jobId}. */
export interface SyncJobRef {
  sourceId: string;
  jobId: string;
}
