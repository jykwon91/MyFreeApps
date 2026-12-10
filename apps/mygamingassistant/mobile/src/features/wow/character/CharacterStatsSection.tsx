import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { attributeLines, summaryLines } from "@mygamingassistant/api-client/wow/lib/character/characterStats";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import CharacterResistances from "./CharacterResistances";
import CharacterSectionHeading from "./CharacterSectionHeading";
import CharacterStatRows from "./CharacterStatRows";
import CharacterStatsTabs from "./CharacterStatsTabs";

/** The game's character pane numbers: health and attributes, the Melee / Ranged / Spell / Defenses group, and resistances. */
export default function CharacterStatsSection({ character }: { character: CharacterResponse }) {
  const { colors, spacing, fontSize } = useTheme();
  const stats = character.stats;
  const note = { fontSize: fontSize.xs, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.md }} testID={CHARACTER_TEST_IDS.stats}>
      <CharacterSectionHeading title={CHARACTER_COPY.sections.stats} />
      {stats ? (
        <>
          <CharacterStatRows lines={[...summaryLines(stats), ...attributeLines(stats)]} testID={CHARACTER_TEST_IDS.summary} />
          <CharacterStatsTabs className={character.class_name} items={character.items} stats={stats} />
          <CharacterResistances resistances={stats.resistances} />
          <Text style={note}>{CHARACTER_COPY.statsNote}</Text>
        </>
      ) : (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CHARACTER_COPY.noStats}</Text>
      )}
    </View>
  );
}
