import { RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { raceClassNames } from "@mygamingassistant/api-client/wow/lib/races/raceClassNames";
import { raceRacialSummary } from "@mygamingassistant/api-client/wow/lib/races/raceRacialSummary";
import type { Race } from "@mygamingassistant/api-client/wow/types/races/race";
import type { RaceFilters } from "@mygamingassistant/api-client/wow/types/races/raceFilters";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RACE_MESSAGES } from "../../../constants/wowRaces";
import LinkRow from "../shared/LinkRow";
import RaceClassIcons from "./RaceClassIcons";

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
    <LinkRow label={spoken.filter(Boolean).join(", ")} onPress={onPress}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{race.name}</Text>
        {race.newInForever ? <Chip label={RACES_TEXT.newRace} /> : null}
      </View>
      <RaceClassIcons classes={race.classes} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{summary}</Text>
    </LinkRow>
  );
}
