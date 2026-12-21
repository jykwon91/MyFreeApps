import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { closeRuleApplied } from "@mygamingassistant/api-client/wow/lib/gear/closeRuleApplied";
import type { GearSlotResult } from "@mygamingassistant/api-client/wow/types/gearSlotResult";
import type { NextGearUpgrade } from "@mygamingassistant/api-client/wow/types/nextGearUpgrade";
import type { RankedGearItem } from "@mygamingassistant/api-client/wow/types/rankedGearItem";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import GearItemRow from "./GearItemRow";
import GearNextUpgrade from "./GearNextUpgrade";
import GearUnknownEpics from "./GearUnknownEpics";

interface GearSlotCardProps {
  result: GearSlotResult;
  itemExtra?: (ranked: RankedGearItem | NextGearUpgrade) => ReactNode;
}

/** One equipment slot: its top items, the next upgrade (leveling) and unknown-source epics (level 60). */
export default function GearSlotCard({ result, itemExtra }: GearSlotCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { group, top, nextUpgrade, unknownEpics } = result;
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={BUILDS_TEST_IDS.slotCard}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {group.label}
        </Text>
        {group.note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{group.note}</Text> : null}
      </View>
      {top.length > 0 ? (
        top.map((ranked, index) => (
          <View key={ranked.item.id} style={index > 0 ? { borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md } : undefined}>
            <GearItemRow
              closeRuleApplied={closeRuleApplied(top, index)}
              extra={itemExtra?.(ranked)}
              isTop={index === 0}
              ranked={ranked}
            />
          </View>
        ))
      ) : (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{GEAR_COPY.nothingToWear}</Text>
      )}
      {nextUpgrade ? <GearNextUpgrade extra={itemExtra?.(nextUpgrade)} upgrade={nextUpgrade} /> : null}
      {unknownEpics.length > 0 ? <GearUnknownEpics itemExtra={itemExtra} items={unknownEpics} /> : null}
    </View>
  );
}
