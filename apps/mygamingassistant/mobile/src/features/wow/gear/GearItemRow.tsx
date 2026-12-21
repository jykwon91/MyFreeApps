import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { describeSource, pctLabel, sourceChipKind } from "@mygamingassistant/api-client/wow/gear/gearSourceText";
import { gearLevelLabel } from "@mygamingassistant/api-client/wow/lib/gear/gearItemText";
import type { RankedGearItem } from "@mygamingassistant/api-client/wow/types/rankedGearItem";
import { Chip, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { BUILDS_ICON_SIZE, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import GearSourceChip from "./GearSourceChip";

interface GearItemRowProps {
  ranked: RankedGearItem;
  /** The card's first item. */
  isTop: boolean;
  /** True when this top pick ranks above a higher-scoring no-source item (the close rule), which the label then says. */
  closeRuleApplied?: boolean;
  /** Shown under the item (the Playstyle builds screen's "Where to get it"). */
  extra?: ReactNode;
}

/** One ranked item: name, level, how it compares, where it comes from. */
export default function GearItemRow({ ranked, isTop, closeRuleApplied = false, extra }: GearItemRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { item, facts, sources } = ranked;
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs }} testID={BUILDS_TEST_IDS.itemRow}>
      <ItemNameWithIcon itemId={item.id} name={item.name} size={BUILDS_ICON_SIZE} />
      <Text style={small}>{GEAR_COPY.scoreLine(pctLabel(ranked.pctOfBest, isTop, closeRuleApplied), ranked.score)}</Text>
      <Text style={small}>{gearLevelLabel(item.requiredLevel, ranked.availableFrom, ranked.availableFromEstimated)}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <GearSourceChip kind={sourceChipKind(sources)} />
        {facts.bindOnPickup ? <Chip label={GEAR_COPY.bindOnPickup} /> : null}
        {facts.requires ? <Chip label={GEAR_COPY.needs(facts.requires.skill, facts.requires.rank)} /> : null}
        {facts.reputation ? <Chip label={GEAR_COPY.reputation(facts.reputation.rank, facts.reputation.faction)} /> : null}
        {facts.pvp ? <Chip label={GEAR_COPY.pvp} /> : null}
      </View>
      {sources.map((source, index) => (
        // Two quests can read the same (same title and level, different side).
        <Text key={`${index}-${describeSource(source)}`} style={small}>
          {describeSource(source)}
        </Text>
      ))}
      {extra}
    </View>
  );
}
