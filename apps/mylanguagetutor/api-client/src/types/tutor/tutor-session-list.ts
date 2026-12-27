import type { TutorSession } from "./tutor-session";

/** Mirrors backend ``SessionListResponse`` (newest first). */
export interface TutorSessionList {
  items: TutorSession[];
  total: number;
  limit: number;
  offset: number;
}
