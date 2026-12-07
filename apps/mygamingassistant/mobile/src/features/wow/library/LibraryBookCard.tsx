import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { LibraryBook } from "@mygamingassistant/api-client/wow/types/library/libraryBook";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { LIBRARY_ICON_SIZE, LIBRARY_MESSAGES, LIBRARY_TEST_IDS } from "../../../constants/wowLibrary";
import CheckRow from "../checklists/CheckRow";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface LibraryBookCardProps {
  book: LibraryBook;
  icons: WowIconFile | null;
  isFound: boolean;
  onToggle: (book: LibraryBook, isFound: boolean) => void;
}

/** One book: icon, name (its details sheet opens from it), item level with its source tag, the in-game description and the "Found" tick. */
function LibraryBookCard({ book, icons, isFound, onToggle }: LibraryBookCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={LIBRARY_TEST_IDS.book}
    >
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <GameIcon icon={icons ? itemIcon(book.id, icons) : null} size={LIBRARY_ICON_SIZE} />
        <View style={{ flex: 1 }}>
          <ItemNameLink itemId={book.id} name={book.name} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{LIBRARY_MESSAGES.level(book.itemLevel)}</Text>
            <ProvenanceBadge provenance={PROVENANCE.client} />
          </View>
        </View>
      </View>
      <Text style={{ fontSize: fontSize.md, fontStyle: "italic", color: colors.mutedForeground }}>{`“${book.description}”`}</Text>
      <CheckRow
        accessibilityLabel={LIBRARY_MESSAGES.foundLabel(book.name)}
        isChecked={isFound}
        label={LIBRARY_MESSAGES.found}
        onToggle={() => onToggle(book, isFound)}
        testID={LIBRARY_TEST_IDS.found}
      />
    </View>
  );
}

export default memo(LibraryBookCard);
