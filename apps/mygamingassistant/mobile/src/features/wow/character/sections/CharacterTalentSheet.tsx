import { talentRankLines } from "@mygamingassistant/api-client/wow/lib/talents/talentRankLines";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { CharacterTalentListEntry } from "@mygamingassistant/api-client/wow/types/character/characterTalentListEntry";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_ITEM_ICON_SIZE, CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import { WOW_FOOTER_MESSAGES } from "../../../../constants/wowFooter";
import GameIcon from "../../shared/GameIcon";

interface CharacterTalentSheetProps {
  /** The talent last opened: kept after the sheet is shut, so it keeps its words while it slides away. */
  entry: CharacterTalentListEntry;
  isOpen: boolean;
  onClose: () => void;
}

/** What a talent does at the character's rank, and at the next one, as the game words them; where Forever changed a rank, what Classic said. */
export default function CharacterTalentSheet({ entry, isOpen, onClose }: CharacterTalentSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[{ label: WOW_FOOTER_MESSAGES.close, onPress: onClose }]} title={entry.talent.name} />
      <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} testID={CHARACTER_TEST_IDS.talentDetails}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <GameIcon icon={fileIcon(entry.talent.icon)} size={CHARACTER_ITEM_ICON_SIZE} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CHARACTER_MESSAGES.talentRank(entry.rank, entry.maxRank)}</Text>
        </View>
        {talentRankLines(entry.talent, entry.rank).map((line) => (
          <View key={line.rank} style={{ gap: spacing.xs }}>
            <Text style={{ fontSize: fontSize.xs, fontWeight: "600", color: colors.mutedForeground }}>{line.label}</Text>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{line.text}</Text>
            {line.classicText ? (
              <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
                {CHARACTER_MESSAGES.classicTextLabel}
                {line.classicText}
              </Text>
            ) : null}
          </View>
        ))}
      </SheetScrollView>
    </SheetModal>
  );
}
