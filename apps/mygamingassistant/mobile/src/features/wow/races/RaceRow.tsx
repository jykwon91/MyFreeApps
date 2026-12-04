import { RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { raceClassNames } from "@mygamingassistant/api-client/wow/lib/races/raceClassNames";
import { raceRacialSummary } from "@mygamingassistant/api-client/wow/lib/races/raceRacialSummary";
import type { Race } from "@mygamingassistant/api-client/wow/types/races/race";
import type { RaceFilters } from "@mygamingassistant/api-client/wow/types/races/raceFilters";
import { Chip, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../../constants/gameBoard";
import { RACE_MESSAGES, RACE_ROW_CLASS_ICON_SIZE } from "../../../constants/wowRaces";
import GameIcon from "../shared/GameIcon";

interface RaceRowProps {
  /** As the filters kept it: only its matching racials. */
  race: Race;
  filters: RaceFilters;
  onPress: () => void;
}

/** One race in the list: its name, its classes as icons and a line about its racials. */
export default function RaceRow({ race, filters, onPress }: RaceRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const summary = raceRacialSummary(race, filters);
  const spoken = [race.name, race.newInForever ? RACES_TEXT.newRace : null, RACE_MESSAGES.rowClasses(raceClassNames(race.classes)), summary];
  return (
    <Pressable
      accessibilityLabel={spoken.filter(Boolean).join(", ")}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.md,
        backgroundColor: pressed ? colors.muted : undefined,
      })}
    >
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{race.name}</Text>
          {race.newInForever ? <Chip label={RACES_TEXT.newRace} /> : null}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          {race.classes.map((id) => (
            <GameIcon icon={classIcon(id)} key={id} size={RACE_ROW_CLASS_ICON_SIZE} />
          ))}
        </View>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{summary}</Text>
      </View>
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {IN_APP_LINK_GLYPH}
      </Text>
    </Pressable>
  );
}
