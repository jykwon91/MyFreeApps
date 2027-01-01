import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { PreBisProgress } from "@mygamingassistant/api-client/wow/types/preBis/preBisProgress";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_MESSAGES } from "../../../constants/wowPreBis";
import PriceStatusLine from "../prices/PriceStatusLine";
import PreBisSlotCard from "./PreBisSlotCard";

interface PreBisSlotsSectionProps {
  plan: PreBisPlan;
  progress: PreBisProgress;
  items: OwnedItems;
  /** Picks the character has no need to get, with the worn piece that scores as high or higher. */
  covered: ReadonlyMap<number, string>;
  onToggle: (id: string) => void;
}

/** A card per slot, the ones still to get first. */
export default function PreBisSlotsSection({ plan, progress, items, covered, onToggle }: PreBisSlotsSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {PRE_BIS_COPY.sections.slots.heading}
      </Text>
      <PriceStatusLine withoutPrices={PRE_BIS_MESSAGES.withoutPrices} />
      {progress.slots.map((slot) => {
        const id = String(slot.pick?.ranked.item.id);
        return (
          <PreBisSlotCard
            coveredBy={slot.pick ? covered.get(slot.pick.ranked.item.id) : undefined}
            isChecked={progress.have.checked.has(id)}
            key={slot.label}
            onToggle={() => onToggle(id)}
            plan={plan}
            slot={slot}
            status={ownershipStatus(items, id)}
          />
        );
      })}
    </View>
  );
}
