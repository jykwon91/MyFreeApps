import type { RaidPageProblem } from "@mygamingassistant/api-client/wow/lib/raidPageError";
import type { RaidPage } from "@mygamingassistant/api-client/wow/types/raid";

/** What a raid screen has to show: the raid last read (kept through a failed or held re-read), why the latest read failed, and the wait while reads are held back. */
export interface RaidPageState {
  page: RaidPage | null;
  /** When `page` was read. */
  fetchedAt: number | undefined;
  /** Why the latest read failed; null while held back (a wait isn't a failure) and when it didn't. */
  problem: RaidPageProblem | null;
  isFetching: boolean;
  /** Milliseconds until reads start again; 0 when they aren't held. */
  msLeft: number;
  refetch: () => Promise<unknown>;
}
