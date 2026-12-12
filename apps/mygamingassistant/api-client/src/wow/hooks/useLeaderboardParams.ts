import { useCallback, useMemo } from "react";
import { useWowSearchParams } from "./useWowSearchParams";
import { LEADERBOARD_PARAMS } from "../data/guild/leaderboardConfig";
import { resolveBoard } from "../lib/guild/guildLeaderboards";
import type { GuildMember } from "../types/guild/guildMember";
import type { LeaderboardParams } from "../types/guild/leaderboardParams";

/** The leaderboard's board (the first one with ranked members when the URL names none) and highlighted character, kept in the URL; picking a board replaces the history entry. */
export function useLeaderboardParams(members: readonly GuildMember[] = []): LeaderboardParams {
  const [params, setParams] = useWowSearchParams();
  const board = useMemo(() => resolveBoard(params.get(LEADERBOARD_PARAMS.board), members), [params, members]);
  const me = (params.get(LEADERBOARD_PARAMS.me) ?? "").toLowerCase();
  const setBoard = useCallback(
    (id: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set(LEADERBOARD_PARAMS.board, id);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { board, me, setBoard };
}
