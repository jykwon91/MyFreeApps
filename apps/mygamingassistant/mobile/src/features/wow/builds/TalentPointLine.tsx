import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { TalentPlanPoint } from "@mygamingassistant/api-client/wow/types/builds/talentPlanPoint";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** "Level 12: Demonic Embrace (3/5)". */
export default function TalentPointLine({ point }: { point: TalentPlanPoint }) {
  const { colors, fontSize } = useTheme();
  return (
    <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
      <Text style={{ color: colors.mutedForeground }}>{BUILDS_COPY.talentPointLevel(point.level)}</Text> {BUILDS_COPY.talentPoint(point.name, point.rank, point.maxRank)}
    </Text>
  );
}
