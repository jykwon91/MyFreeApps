/** A client error report as GET /test/client-error-reports returns it. */
export interface StoredClientErrorReport {
  user_id: string | null;
  platform: string;
  kind: string;
  screen: string | null;
  message: string;
}
