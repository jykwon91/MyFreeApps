import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { leftOutReason } from "@mygamingassistant/api-client/wow/lib/preBis/itemWays";
import { preBisWaySummary } from "@mygamingassistant/api-client/wow/lib/preBis/preBisWaySummary";
import type { OwnershipStatus } from "@mygamingassistant/api-client/wow/types/owned/ownershipStatus";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { PreBisSlot } from "@mygamingassistant/api-client/wow/types/preBis/preBisSlot";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { PRE_BIS_ITEM_ICON_SIZE, PRE_BIS_PICK_ICON_SIZE, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import TextLink from "../shared/TextLink";
import PreBisChoiceView from "./PreBisChoiceView";
import PreBisTick from "./PreBisTick";

interface PreBisSlotCardProps {
  slot: PreBisSlot;
  plan: PreBisPlan;
  isChecked: boolean;
  status: OwnershipStatus;
  /** The worn piece that scores as high or higher than the pick, when there is one. */
  coveredBy?: string;
  onToggle: () => void;
}

/** One slot: the pick and where it comes from in a line; every source, the next best and what was passed over behind "How to get it". */
export default function PreBisSlotCard({ slot, plan, isChecked, status, coveredBy, onToggle }: PreBisSlotCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const { pick, fallback, skipped } = slot;
  const body = { fontSize: fontSize.md, color: colors.foreground };
  const clash = pick ? plan.clashes.get(pick.ranked.item.id) : undefined;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={PRE_BIS_TEST_IDS.slot}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {slot.label}
      </Text>
      {pick ? (
        <>
          <ItemNameWithIcon itemId={pick.ranked.item.id} name={pick.ranked.item.name} size={PRE_BIS_PICK_ICON_SIZE} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{preBisWaySummary(pick.ways)}</Text>
          <PreBisTick isChecked={isChecked} name={pick.ranked.item.name} onToggle={onToggle} status={status} />
        </>
      ) : (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{PRE_BIS_COPY.noWayForSlot}</Text>
      )}
      {coveredBy ? (
        <Text style={body} testID={PRE_BIS_TEST_IDS.covered}>
          {PRE_BIS_COPY.coveredNote(coveredBy)}
        </Text>
      ) : null}
      {clash ? (
        <Text style={body} testID={PRE_BIS_TEST_IDS.clash}>
          {PRE_BIS_COPY.clash(clash)}
        </Text>
      ) : null}
      <TextLink accessibilityLabel={`${isOpen ? PRE_BIS_COPY.hide : PRE_BIS_COPY.howToGet}: ${slot.label}`} isExpanded={isOpen} label={isOpen ? PRE_BIS_COPY.hide : PRE_BIS_COPY.howToGet} onPress={() => setIsOpen(!isOpen)} />
      {isOpen ? (
        <View style={{ gap: spacing.lg }} testID={PRE_BIS_TEST_IDS.slotWays}>
          {pick ? <PreBisChoiceView choice={pick} plan={plan} withName={false} /> : null}
          {fallback ? (
            <View style={{ gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md }}>
              <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>
                {PRE_BIS_COPY.nextBest}
              </Text>
              <PreBisChoiceView choice={fallback} plan={plan} />
            </View>
          ) : null}
          {skipped.length > 0 ? (
            <View style={{ gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md }}>
              <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>
                {PRE_BIS_COPY.leftOut}
              </Text>
              {skipped.map((choice) => (
                <View key={choice.ranked.item.id}>
                  <ItemNameWithIcon itemId={choice.ranked.item.id} name={choice.ranked.item.name} size={PRE_BIS_ITEM_ICON_SIZE} />
                  <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{leftOutReason(choice.ways)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
