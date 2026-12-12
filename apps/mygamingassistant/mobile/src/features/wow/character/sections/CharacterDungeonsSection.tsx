import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { DUNGEONS_FAILED_NOTE, DUNGEONS_FRESHNESS_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterDungeonsConfig";
import { dungeonCompletions, dungeonsSummary, dungeonTitle } from "@mygamingassistant/api-client/wow/lib/character/characterDungeons";
import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import CharacterDungeonRow from "./CharacterDungeonRow";
import CharacterSection from "./CharacterSection";
import CharacterSectionNote from "./CharacterSectionNote";

/** Every dungeon in level order, done (its final boss killed) or not. Open on arrival, as on the website. */
export default function CharacterDungeonsSection({ character }: { character: CharacterResponse }) {
  const { colors, fontSize } = useTheme();
  const dungeons = character.dungeons;
  return (
    <CharacterSection defaultOpen summary={dungeonsSummary(dungeons)} testID={CHARACTER_TEST_IDS.dungeons} title={CHARACTER_COPY.sections.dungeons}>
      {dungeons ? (
        <>
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
            {CHARACTER_COPY.dungeonsCompleted} <Text style={{ fontWeight: "600" }}>{formatWhole(dungeonCompletions(dungeons))}</Text>
          </Text>
          <View>
            {dungeons.dungeons.map((dungeon) => (
              <CharacterDungeonRow dungeon={dungeon} key={dungeonTitle(dungeon)} level={character.level} />
            ))}
          </View>
          <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{DUNGEONS_FRESHNESS_NOTE}</Text>
        </>
      ) : (
        <CharacterSectionNote>{DUNGEONS_FAILED_NOTE}</CharacterSectionNote>
      )}
    </CharacterSection>
  );
}
