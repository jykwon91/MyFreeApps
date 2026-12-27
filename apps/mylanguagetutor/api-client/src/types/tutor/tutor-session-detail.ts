import type { TutorSession } from "./tutor-session";
import type { TutorTurn } from "./tutor-turn";

/** Mirrors backend ``SessionDetailResponse``: a session with its turns ordered by seq. */
export interface TutorSessionDetail extends TutorSession {
  turns: TutorTurn[];
}
