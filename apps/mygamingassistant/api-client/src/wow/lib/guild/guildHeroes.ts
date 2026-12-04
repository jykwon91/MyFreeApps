import { LEADERBOARDS } from "../../data/guild/leaderboardConfig";
import { heroHint } from "./guildChase";
import { isGainBoard, rankBoard } from "./guildLeaderboards";
import type { BoardHero } from "../../types/guild/boardHero";
import type { GuildMember } from "../../types/guild/guildMember";

/** The leader of each gains board that has anyone on it, in board order, with the hint about who's chasing them. */
export function weeklyHeroes(members: readonly GuildMember[]): BoardHero[] {
  const heroes: BoardHero[] = [];
  for (const board of LEADERBOARDS.filter(isGainBoard)) {
    const [leader, runnerUp = null] = rankBoard(members, board);
    if (!leader) continue;
    heroes.push({ board, leader, runnerUp, hint: heroHint(board.id, leader, runnerUp) });
  }
  return heroes;
}
