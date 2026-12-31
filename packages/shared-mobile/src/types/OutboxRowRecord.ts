/** A row of the table, as SQLite returns it: the payload still JSON text. */
export interface OutboxRowRecord {
  id: number;
  client_id: string;
  account_id: string;
  kind: string;
  payload: string;
  file_uri: string | null;
  depends_on: number | null;
  attempts: number;
  next_attempt_at: number;
  status: "queued" | "failed";
  captured_at: string;
  created_at: string;
}
