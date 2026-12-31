/** A photo to send with the visit: where its file waits on the phone, and when it was taken. */
export interface PhotoSubmission {
  client_id: string;
  file_uri: string;
  taken_at: string | null;
}
