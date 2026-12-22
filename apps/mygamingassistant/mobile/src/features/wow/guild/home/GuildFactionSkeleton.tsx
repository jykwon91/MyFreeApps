import { LoadingRegion, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_HOME_MESSAGES, GUILD_HOME_SKELETON, GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import SkeletonLine from "../../../shared/SkeletonLine";
import GuildRowSkeleton from "./GuildRowSkeleton";

/** The faction board's standings while they load: the status line and rows. The picker above it stays in place. */
export default function GuildFactionSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={GUILD_HOME_MESSAGES.loadingFaction} style={{ gap: spacing.md }} testID={GUILD_HOME_TEST_IDS.factionSkeleton}>
      <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="70%" />
      <View style={{ gap: spacing.sm }}>
        {Array.from({ length: GUILD_HOME_SKELETON.factionRows }, (_, index) => (
          <GuildRowSkeleton key={index} />
        ))}
      </View>
    </LoadingRegion>
  );
}
