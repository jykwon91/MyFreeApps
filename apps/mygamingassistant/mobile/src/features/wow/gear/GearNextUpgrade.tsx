import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { sourceChipKind } from "@mygamingassistant/api-client/wow/gear/gearSourceText";
import { needsText } from "@mygamingassistant/api-client/wow/lib/professions/skillRequirement";
import type { NextGearUpgrade } from "@mygamingassistant/api-client/wow/types/nextGearUpgrade";
import { Chip, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { BUILDS_ICON_SIZE, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import GearSourceChip from "./GearSourceChip";

/** "Next upgrade at level 38: Battle Healer's Cloak (135% of your best now)"; no percent with nothing to compare. */
export default function GearNextUpgrade({ upgrade, extra }: { upgrade: NextGearUpgrade; extra?: ReactNode }) {
  const { colors, spacing, fontSize } = useTheme();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md }} testID={BUILDS_TEST_IDS.nextUpgrade}>
      <Text style={small}>{GEAR_COPY.nextUpgradeLead(upgrade.availableFromEstimated, upgrade.availableFrom)}</Text>
      <ItemNameWithIcon itemId={upgrade.item.id} name={upgrade.item.name} size={BUILDS_ICON_SIZE} />
      {upgrade.pctOfBest !== null ? <Text style={small}>{GEAR_COPY.pctOfYourBest(upgrade.pctOfBest)}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <GearSourceChip kind={sourceChipKind(upgrade.sources)} />
        {upgrade.facts.requires ? <Chip label={needsText(upgrade.facts.requires)} /> : null}
      </View>
      {extra}
    </View>
  );
}
