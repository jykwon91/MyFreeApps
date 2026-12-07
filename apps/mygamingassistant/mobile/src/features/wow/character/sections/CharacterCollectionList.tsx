import { COLLECTION_FAILED_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterCollectionsConfig";
import { collectibleLabel } from "@mygamingassistant/api-client/wow/lib/character/characterCollections";
import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import type { CharacterCollectible } from "@mygamingassistant/api-client/wow/types/character/characterCollectible";
import { LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { CHARACTER_COLLECTION_PREVIEW, CHARACTER_MESSAGES } from "../../../../constants/wowCharacter";
import CharacterSectionNote from "./CharacterSectionNote";

interface CharacterCollectionListProps {
  title: string;
  /** What the list is of, for what is said when it grows ("mounts"). */
  noun: string;
  items: readonly CharacterCollectible[] | null;
  emptyNote: string;
  testID: string;
}

/** One heading and its names, "Mounts (2)", alphabetical as the server sends them. A long list shows its first names, and the rest on "Show all". */
export default function CharacterCollectionList({ title, noun, items, emptyNote, testID }: CharacterCollectionListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isAll, setIsAll] = useState(false);
  useAnnouncement(isAll && items ? CHARACTER_MESSAGES.showingAll(formatWhole(items.length), noun) : undefined, "polite");

  function renderBody() {
    if (items === null) return <CharacterSectionNote>{COLLECTION_FAILED_NOTE}</CharacterSectionNote>;
    if (items.length === 0) return <CharacterSectionNote>{emptyNote}</CharacterSectionNote>;
    const shown = isAll ? items : items.slice(0, CHARACTER_COLLECTION_PREVIEW);
    return (
      <>
        {shown.map((item) => (
          <Text key={item.id} style={{ paddingVertical: spacing.xs, fontSize: fontSize.sm, color: colors.foreground }}>
            {collectibleLabel(item)}
          </Text>
        ))}
        {shown.length < items.length ? (
          <LoadingButton onPress={() => setIsAll(true)} variant="secondary">
            {CHARACTER_MESSAGES.showAll(formatWhole(items.length))}
          </LoadingButton>
        ) : null}
      </>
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
