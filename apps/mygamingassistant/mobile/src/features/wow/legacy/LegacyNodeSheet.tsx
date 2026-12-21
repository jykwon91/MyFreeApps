import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { LegacyNode } from "@mygamingassistant/api-client/wow/types/legacy/legacyNode";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LEGACY_SHEET_ICON_SIZE } from "../../../constants/wowLegacy";
import { TALENT_MESSAGES } from "../../../constants/wowTalents";
import { WOW_FOOTER_MESSAGES } from "../../../constants/wowFooter";
import GameIcon from "../shared/GameIcon";

interface LegacyNodeSheetProps {
  /** The node last opened: kept after the sheet is shut, so it keeps its words while it slides away. */
  node: LegacyNode;
  treeName: string;
  rank: number;
  isOpen: boolean;
  onClose: () => void;
  testID: string;
}

/** What a Legacy talent does, as the game files word it, with its rank and when it opens. */
export default function LegacyNodeSheet({ node, treeName, rank, isOpen, onClose, testID }: LegacyNodeSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const name = node.comingLater ? LEGACY_COPY.details.comingLater : node.name;
  const facts = [treeName];
  if (!node.comingLater) facts.push(TALENT_MESSAGES.rank(rank, node.maxRanks));
  if (node.gate > 0) facts.push(LEGACY_COPY.details.opensAfter(node.gate, treeName));
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[{ label: WOW_FOOTER_MESSAGES.close, onPress: onClose }]} title={name} />
      <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} testID={testID}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <GameIcon icon={fileIcon(node.icon)} size={LEGACY_SHEET_ICON_SIZE} />
          <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>{facts.join(LEGACY_COPY.details.separator)}</Text>
        </View>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{node.text ?? LEGACY_COPY.details.textMissing}</Text>
        {!node.comingLater && node.maxRanks > 1 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{LEGACY_COPY.details.perRank}</Text> : null}
      </SheetScrollView>
    </SheetModal>
  );
}
