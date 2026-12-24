/** Failed reads in a row of one watched sync job (useConsecutiveReadFailures). */
export interface ReadFailures {
  count: number;
  lastError: unknown;
}
