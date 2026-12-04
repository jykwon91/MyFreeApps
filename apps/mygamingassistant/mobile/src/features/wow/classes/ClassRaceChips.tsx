import { RACES_PAGE_PATH, RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import type { ClassRace } from "@mygamingassistant/api-client/wow/lib/classes/classRaces";
import { ChipButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import WowLink from "../shared/WowLink";

/** A chip per race; it opens the race, and says when the pairing is new in Forever. */
export default function ClassRaceChips({ races }: { races: readonly ClassRace[] }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {races.map((race) => {
        const label = race.isNew ? `${race.name} · ${RACES_TEXT.newClass}` : race.name;
        return (
          <WowLink
            fallback={<Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>}
            href={`${RACES_PAGE_PATH}/${race.slug}`}
            key={race.slug}
          >
            {(open) => <ChipButton label={label} onPress={open} />}
          </WowLink>
        );
      })}
    </View>
  );
}
