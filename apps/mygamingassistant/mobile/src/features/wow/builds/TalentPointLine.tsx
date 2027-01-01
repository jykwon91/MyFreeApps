import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { TalentPlanPoint } from "@mygamingassistant/api-client/wow/types/builds/talentPlanPoint";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUILDS_TALENT_ICON_SIZE } from "../../../constants/wowBuilds";
import GameIcon from "../shared/GameIcon";

/** "Level 12: Demonic Embrace (3/5)", with the talent's icon. */
export default function TalentPointLine({ point }: { point: TalentPlanPoint }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <GameIcon icon={fileIcon(point.icon)} size={BUILDS_TALENT_ICON_SIZE} />
      <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>
        <Text style={{ color: colors.mutedForeground }}>{BUILDS_COPY.talentPointLevel(point.level)}</Text> {BUILDS_COPY.talentPoint(point.name, point.rank, point.maxRank)}
      </Text>
    </View>
  );
}
