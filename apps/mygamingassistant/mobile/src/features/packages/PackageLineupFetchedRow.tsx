import { useGetLineupQuery } from "@mygamingassistant/api-client/store/lineupsApi";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import { isNotFound } from "../../utils/apiErrors";
import PackageLineupLink from "./PackageLineupLink";
import PackageLineupSkeletonRow from "./PackageLineupSkeletonRow";

interface PackageLineupFetchedRowProps {
  lineupId: string;
  game: Game | undefined;
}

/** A lineup the map's list didn't hold (a package can name a lineup from another map), loaded by itself. */
export default function PackageLineupFetchedRow({ lineupId, game }: PackageLineupFetchedRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { data: lineup, error, refetch } = useGetLineupQuery(lineupId);

  if (lineup) return <PackageLineupLink game={game} lineup={lineup} />;
  if (isNotFound(error)) {
    return (
      <View style={{ minHeight: spacing.xl, justifyContent: "center", paddingVertical: spacing.sm }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PACKAGES_MESSAGES.lineupGone}</Text>
      </View>
    );
  }
  if (error) {
    return (
      <View style={{ paddingVertical: spacing.sm }}>
        <SectionError
          message={PACKAGES_MESSAGES.lineupFailed}
          onRetry={() => refetch()}
          retryLabel={PACKAGES_MESSAGES.retry}
          retryingLabel={PACKAGES_MESSAGES.retrying}
        />
      </View>
    );
  }
  return (
    <View accessibilityLabel={PACKAGES_MESSAGES.lineupLoading} accessibilityState={{ busy: true }} accessible>
      <PackageLineupSkeletonRow />
    </View>
  );
}
