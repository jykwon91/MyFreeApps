import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import type { CharacterTalentListEntry } from "@mygamingassistant/api-client/wow/types/character/characterTalentListEntry";
import type { CharacterTalentListTree } from "@mygamingassistant/api-client/wow/types/character/characterTalentListTree";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_MESSAGES } from "../../../../constants/wowCharacter";
import CharacterTalentRow from "./CharacterTalentRow";

interface CharacterTalentListProps {
  list: CharacterTalentListTree;
  onOpen: (entry: CharacterTalentListEntry) => void;
}

/** The talents picked in one tree, in the tree's own order, under a line saying a tap shows what each does. */
export default function CharacterTalentList({ list, onOpen }: CharacterTalentListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (list.talents.length === 0) return <Text style={small}>{CHARACTER_MESSAGES.noPointsInTree}</Text>;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{CHARACTER_COPY.talentHint}</Text>
      {list.talents.map((entry) => (
        <CharacterTalentRow entry={entry} key={entry.talent.id} onOpen={() => onOpen(entry)} />
      ))}
    </View>
  );
}
