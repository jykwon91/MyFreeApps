import type { Lineup } from "@mygamingassistant/api-client/types/game";

/** The pinned lineups among `lineups`, in the order they were pinned (a package's pins keep its throw order); a pin whose lineup isn't there is left out. */
export function pinnedLineupsInOrder(lineups: readonly Lineup[], pinnedIds: readonly string[]): Lineup[] {
  const byId = new Map(lineups.map((lineup) => [lineup.id, lineup]));
  return pinnedIds.flatMap((id) => byId.get(id) ?? []);
}
