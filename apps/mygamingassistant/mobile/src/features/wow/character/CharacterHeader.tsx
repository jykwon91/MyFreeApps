import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { characterBadges } from "@mygamingassistant/api-client/wow/lib/character/characterBadges";
import { characterFullName } from "@mygamingassistant/api-client/wow/lib/character/characterFullName";
import { characterGuildTag } from "@mygamingassistant/api-client/wow/lib/character/characterGuildTag";
import { knownItemLevel } from "@mygamingassistant/api-client/wow/lib/character/knownItemLevel";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import CharacterKeepControls from "./CharacterKeepControls";
import CharacterRender from "./CharacterRender";
import UseCharacter from "./UseCharacter";

interface CharacterHeaderProps {
  character: CharacterResponse;
  answeredAt: number;
  isSaved: boolean;
}

/** The picture, who the character is, when Blizzard last saw them, and the way to set MGA's pages to them. */
export default function CharacterHeader({ character, answeredAt, isSaved }: CharacterHeaderProps) {
  const { colors, spacing, fontSize } = useTheme();
  const name = characterFullName(character);
  const guild = characterGuildTag(character.guild);
  const level = knownItemLevel(character.equipped_item_level);
  const itemLevel = level === null ? "" : ` · ${CHARACTER_COPY.itemLevel(level)}`;
  return (
    <View style={{ gap: spacing.sm }}>
      <CharacterRender answeredAt={answeredAt} character={character} isSaved={isSaved} />
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "700", color: colors.foreground }} testID={CHARACTER_TEST_IDS.name}>
        {name}
      </Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }} testID={CHARACTER_TEST_IDS.line}>
        {CHARACTER_COPY.levelLine(character.level, character.race, character.class_name)}
        {itemLevel}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} testID={CHARACTER_TEST_IDS.chips}>
        {characterBadges(character).map((badge) => (
          <Chip key={badge} label={badge} />
        ))}
        {character.guild && guild ? (
          // The game's angle brackets would be read out as "less than".
          <View accessibilityLabel={CHARACTER_MESSAGES.guild(character.guild)} accessible>
            <Chip label={guild} />
          </View>
        ) : null}
      </View>
      {character.last_login ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CHARACTER_COPY.lastLogOut(relativeTime(character.last_login))}</Text>
      ) : null}
      {/* On a saved sheet a change here would blank the screen being read (the buttons go with the selection). */}
      {isSaved ? null : <UseCharacter character={character} />}
      {isSaved ? null : <CharacterKeepControls name={name} slug={character.slug} />}
    </View>
  );
}
