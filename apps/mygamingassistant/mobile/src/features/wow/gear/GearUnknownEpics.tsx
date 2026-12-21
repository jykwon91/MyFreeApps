import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import type { RankedGearItem } from "@mygamingassistant/api-client/wow/types/rankedGearItem";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { View } from "react-native";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import FoldingSection from "../shared/FoldingSection";
import GearItemRow from "./GearItemRow";

/** Level 60 epics nothing says where to get: they may be raid loot, so they're kept out of the list, behind a fold. */
export default function GearUnknownEpics({ items, itemExtra }: { items: readonly RankedGearItem[]; itemExtra?: (ranked: RankedGearItem) => ReactNode }) {
  const { spacing } = useTheme();
  const summary = GEAR_COPY.unknownEpicsSummary(items.length);
  return (
    <FoldingSection actionLabel={summary} summary={GEAR_COPY.unknownEpicsNote} testID={BUILDS_TEST_IDS.unknownEpics} title={summary}>
      {items.map((ranked) => (
        <View key={ranked.item.id} style={{ gap: spacing.md }}>
          <GearItemRow extra={itemExtra?.(ranked)} isTop={false} ranked={ranked} />
        </View>
      ))}
    </FoldingSection>
  );
}
