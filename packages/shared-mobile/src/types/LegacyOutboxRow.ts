/** A row of the version 1 table, as it was stored. */
export interface LegacyOutboxRow {
  seq: number;
  client_id: string;
  account_id: string;
  text: string;
  captured_at: string;
  attempts: number;
  next_at: number;
  state: string;
}
