import { useGetLineupQuery } from "@mygamingassistant/api-client/store/lineupsApi";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { LoadingRegion, SectionError, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { Text } from "react-native";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import { isNotFound } from "../../utils/apiErrors";
import LineupRow from "../maps/LineupRow";
import PackageLineupSkeletonRow from "./PackageLineupSkeletonRow";

interface PackageLineupRowProps {
  lineupId: string;
  game: Game | undefined;
}

/** One of a package's lineups. The package only lists ids, so each row loads its own lineup and fails on its own. */
export default function PackageLineupRow({ lineupId, game }: PackageLineupRowProps) {
  const { colors, fontSize } = useTheme();
  const router = useRouter();
  const { data: lineup, error, refetch } = useGetLineupQuery(lineupId);

  if (lineup) return <LineupRow game={game} lineup={lineup} onPress={() => router.push({ pathname: "/lineups/[id]", params: { id: lineup.id } })} />;
  if (isNotFound(error)) return <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PACKAGES_MESSAGES.lineupGone}</Text>;
  if (error) {
    return (
      <SectionError
        message={PACKAGES_MESSAGES.lineupFailed}
        onRetry={() => refetch()}
        retryLabel={PACKAGES_MESSAGES.retry}
        retryingLabel={PACKAGES_MESSAGES.retrying}
      />
    );
  }
  return (
    <LoadingRegion label={PACKAGES_MESSAGES.lineupLoading}>
      <PackageLineupSkeletonRow />
    </LoadingRegion>
  );
}
