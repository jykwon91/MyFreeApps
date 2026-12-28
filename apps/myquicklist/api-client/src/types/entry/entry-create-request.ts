/** Body of POST /entries. */
export interface EntryCreateRequest {
  text: string;
  /** Reused on every retry of one capture, so a request that did land isn't saved twice. */
  client_id: string;
  captured_at: string;
}
