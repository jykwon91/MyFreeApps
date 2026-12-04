import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { RACES_TEXT, RACIAL_KIND_LABEL } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { Racial } from "@mygamingassistant/api-client/wow/types/races/racial";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RACIAL_ICON_SIZE } from "../../../constants/wowRaces";
import GameIcon from "../shared/GameIcon";
import RacialStatusLabel from "./RacialStatusLabel";
import RacialText from "./RacialText";

/** One racial: icon, name, Active or Passive, how it compares with Classic, and its text. */
export default function RacialItem({ racial }: { racial: Racial }) {
  const { colors, spacing, fontSize } = useTheme();
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <GameIcon icon={fileIcon(racial.icon)} size={RACIAL_ICON_SIZE} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {racial.name}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
            <Text style={note}>{RACIAL_KIND_LABEL[racial.kind]}</Text>
            <RacialStatusLabel status={racial.status} />
          </View>
          {racial.wasName ? <Text style={note}>{RACES_COPY.wasName(racial.wasName)}</Text> : null}
        </View>
      </View>
      <RacialText racial={racial} />
      {racial.partial ? <Text style={note}>{RACES_TEXT.unknownValue}</Text> : null}
    </View>
  );
}
