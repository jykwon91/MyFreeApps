import type { Reaction } from "../reaction";

/** What a visit says about itself: its POST /visits body without the place, which is found separately. */
export interface VisitFields {
  client_id: string;
  visited_at: string;
  local_tz: string;
  left_at: string | null;
  reaction: Reaction | null;
  would_return: boolean | null;
  notes: string | null;
}
