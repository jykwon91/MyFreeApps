import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { talentOrderRows } from "@mygamingassistant/api-client/wow/lib/talents/talentOrderRows";
import type { TalentOrderEntry } from "@mygamingassistant/api-client/wow/types/talents/talentOrderEntry";
import type { TalentTree } from "@mygamingassistant/api-client/wow/types/talents/talentTree";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import Undo2 from "lucide-react-native/icons/undo-2";
import { Pressable, Text, View } from "react-native";
import { TALENT_MESSAGES, TALENT_ORDER_ICON_SIZE, TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import FoldingSection from "../shared/FoldingSection";
import GameIcon from "../shared/GameIcon";

interface TalentOrderListProps {
  order: readonly TalentOrderEntry[];
  trees: readonly TalentTree[];
  /** Takes the newest point back out. */
  onRemoveLast: () => void;
}

/** The points in the order they were spent, "Level N: Tree - Talent", in a section that folds. The newest point has an undo. */
export default function TalentOrderList({ order, trees, onRemoveLast }: TalentOrderListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  if (order.length === 0) {
    return (
      <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md }} testID={TALENTS_TEST_IDS.order}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{TALENTS_COPY.orderEmpty}</Text>
      </View>
    );
  }
  return (
    <FoldingSection
      actionLabel={TALENT_MESSAGES.orderToggle(order.length)}
      defaultOpen
      summary={TALENT_MESSAGES.orderSummary(order.length)}
      testID={TALENTS_TEST_IDS.order}
      title={TALENTS_COPY.orderTitle}
    >
      {talentOrderRows(order, trees).map((row) => (
        <View
          key={row.index}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: MIN_TOUCH_TARGET }}
          testID={TALENTS_TEST_IDS.orderRow}
        >
          <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ minWidth: spacing.xxl * 2, fontSize: fontSize.sm, color: colors.mutedForeground }}>{TALENT_MESSAGES.levelPrefix(row.level)}</Text>
          <GameIcon icon={fileIcon(row.icon)} size={TALENT_ORDER_ICON_SIZE} />
          <Text accessibilityLabel={TALENT_MESSAGES.orderRow(row.level, row.treeName, row.talentName)} style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>
            <Text style={{ color: colors.mutedForeground }}>{row.treeName}</Text>
            {" - "}
            <Text style={{ fontWeight: "600" }}>{row.talentName}</Text>
          </Text>
          {row.isLast ? (
            <Pressable
              accessibilityLabel={TALENTS_COPY.undoLast(row.talentName)}
              accessibilityRole="button"
              onPress={onRemoveLast}
              style={{ width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder }}
              testID={TALENTS_TEST_IDS.orderUndo}
            >
              <Undo2 color={colors.foreground} size={fontSize.lg} />
            </Pressable>
          ) : null}
        </View>
      ))}
    </FoldingSection>
  );
}
