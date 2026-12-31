/** A photo as the API returns it: short-lived signed URLs for both sizes. */
export interface Media {
  id: string;
  client_id: string;
  visit_id: string;
  dish_id: string | null;
  content_type: string;
  size_bytes: number;
  taken_at: string | null;
  status: string;
  /** Null while the photo is pending. */
  url: string | null;
  thumb_url: string | null;
  /** When both URLs stop working: fetch the visit's photos again after this. */
  expires_at: string | null;
  created_at: string;
}
