/** A photo added to the visit being logged: its file is already re-encoded and waiting in the app's documents folder. */
export interface DraftPhoto {
  client_id: string;
  file_uri: string;
  taken_at: string | null;
}
