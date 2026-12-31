import type { Reaction } from "../reaction";

/** A visit as the API returns it. */
export interface Visit {
  id: string;
  client_id: string;
  place_id: string;
  visited_at: string;
  local_tz: string;
  left_at: string | null;
  reaction: Reaction | null;
  would_return: boolean | null;
  notes: string | null;
  nudge_sent_at: string | null;
  nudge_dismissed_at: string | null;
  created_at: string;
  updated_at: string;
}
