import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { talentRankLines } from "@mygamingassistant/api-client/wow/lib/talents/talentRankLines";
import type { Talent } from "@mygamingassistant/api-client/wow/types/talents/talent";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_MESSAGES } from "../../../constants/wowCharacter";
import { WOW_FOOTER_MESSAGES } from "../../../constants/wowFooter";
import { TALENT_SHEET_ICON_SIZE, TALENT_MESSAGES } from "../../../constants/wowTalents";
import GameIcon from "../shared/GameIcon";

interface TalentRankSheetProps {
  /** The talent last opened: kept after the sheet is shut, so it keeps its words while it slides away. */
  talent: Talent;
  rank: number;
  isOpen: boolean;
  onClose: () => void;
  testID: string;
}

/** What a talent does at a rank, and at the next one, as the game words them; where Forever changed a rank, what Classic said. */
export default function TalentRankSheet({ talent, rank, isOpen, onClose, testID }: TalentRankSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[{ label: WOW_FOOTER_MESSAGES.close, onPress: onClose }]} title={talent.name} />
      <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} testID={testID}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <GameIcon icon={fileIcon(talent.icon)} size={TALENT_SHEET_ICON_SIZE} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{TALENT_MESSAGES.rank(rank, talent.ranks.length)}</Text>
        </View>
        {talentRankLines(talent, rank).map((line) => (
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
