import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import { useRouter } from "expo-router";
import LineupRow from "../maps/LineupRow";

interface PackageLineupLinkProps {
  lineup: Lineup;
  game: Game | undefined;
}

/** A lineup's row that opens the lineup's own screen. */
export default function PackageLineupLink({ lineup, game }: PackageLineupLinkProps) {
  const router = useRouter();
  return <LineupRow game={game} lineup={lineup} onPress={() => router.push({ pathname: "/lineups/[id]", params: { id: lineup.id } })} />;
}
