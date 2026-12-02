import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import PackageLineupFetchedRow from "./PackageLineupFetchedRow";
import PackageLineupLink from "./PackageLineupLink";

interface PackageLineupRowProps {
  lineupId: string;
  /** The lineup from the map's list, when the list has it. */
  lineup: Lineup | undefined;
  game: Game | undefined;
}

/** One of a package's lineups: from the map's list when it's there, else loaded by id. */
export default function PackageLineupRow({ lineupId, lineup, game }: PackageLineupRowProps) {
  return lineup ? <PackageLineupLink game={game} lineup={lineup} /> : <PackageLineupFetchedRow game={game} lineupId={lineupId} />;
}
