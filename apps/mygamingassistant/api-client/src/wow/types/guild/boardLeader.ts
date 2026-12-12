import type { LeaderboardEntry } from "./leaderboardEntry";

/** Who tops a board: the first of those ranked 1st, and how many share that place with them. */
export interface BoardLeader {
  entry: LeaderboardEntry;
  tiedWith: number;
}
