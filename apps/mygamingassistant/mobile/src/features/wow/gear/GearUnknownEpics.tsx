import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import type { RankedGearItem } from "@mygamingassistant/api-client/wow/types/rankedGearItem";
import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { BUILDS_CHEVRON_SIZE, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import GearItemRow from "./GearItemRow";

/** Level 60 epics nothing says where to get: they may be raid loot, so they're kept out of the list, behind a fold inside the slot's card. */
export default function GearUnknownEpics({ items, itemExtra }: { items: readonly RankedGearItem[]; itemExtra?: (ranked: RankedGearItem) => ReactNode }) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const summary = GEAR_COPY.unknownEpicsSummary(items.length);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={{ gap: spacing.md }} testID={BUILDS_TEST_IDS.unknownEpics}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={BUILDS_CHEVRON_SIZE} />}
        actionLabel={summary}
        below={<Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GEAR_COPY.unknownEpicsNote}</Text>}
        isOpen={isOpen}
        onToggle={() => setIsOpen(!isOpen)}
        title={summary}
        titleSize="md"
      />
      {isOpen ? items.map((ranked) => <GearItemRow extra={itemExtra?.(ranked)} isTop={false} key={ranked.item.id} ranked={ranked} />) : null}
    </View>
  );
}
