import { COLLECTION_FAILED_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterCollectionsConfig";
import { collectibleLabel } from "@mygamingassistant/api-client/wow/lib/character/characterCollections";
import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import type { CharacterCollectible } from "@mygamingassistant/api-client/wow/types/character/characterCollectible";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import CharacterCappedList from "./CharacterCappedList";
import CharacterSectionNote from "./CharacterSectionNote";

interface CharacterCollectionListProps {
  title: string;
  /** What the list is of, for what is said when it grows ("mounts"). */
  noun: string;
  items: readonly CharacterCollectible[] | null;
  emptyNote: string;
  testID: string;
}

/** One heading and its names, "Mounts (2)", alphabetical as the server sends them. */
export default function CharacterCollectionList({ title, noun, items, emptyNote, testID }: CharacterCollectionListProps) {
  const { colors, spacing, fontSize } = useTheme();

  function renderBody() {
    if (items === null) return <CharacterSectionNote>{COLLECTION_FAILED_NOTE}</CharacterSectionNote>;
    if (items.length === 0) return <CharacterSectionNote>{emptyNote}</CharacterSectionNote>;
    return (
      <CharacterCappedList
        items={items}
        keyOf={(item) => item.id}
        noun={noun}
        renderItem={(item) => <Text style={{ paddingVertical: spacing.xs, fontSize: fontSize.sm, color: colors.foreground }}>{collectibleLabel(item)}</Text>}
      />
    );
  }

  return (
    <View style={{ gap: spacing.xs }} testID={testID}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {title}
        {items ? <Text style={{ fontWeight: "400", color: colors.mutedForeground }}> ({formatWhole(items.length)})</Text> : null}
      </Text>
      {renderBody()}
    </View>
  );
}
