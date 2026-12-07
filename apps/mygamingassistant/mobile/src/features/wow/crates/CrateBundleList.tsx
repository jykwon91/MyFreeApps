import { CRATE_CHEAPEST_LABEL } from "@mygamingassistant/api-client/wow/data/professions/crates/cratesCopy";
import type { CrateBundleRow } from "@mygamingassistant/api-client/wow/types/crates/crateBundleRow";
import { useTheme } from "@platform/mobile";
import Check from "lucide-react-native/icons/check";
import { Text, View } from "react-native";
import { CRATES_MESSAGES, CRATES_TEST_IDS } from "../../../constants/wowCrates";
import { crateBundlePriceText } from "../../../utils/crateText";
import ItemNameLink from "../items/ItemNameLink";
import PriceSlot from "../professionTiers/PriceSlot";
import CappedList from "../shared/CappedList";

const ICON_SIZE = 14;

interface CrateBundleListProps {
  bundles: readonly CrateBundleRow[];
  /** True while the prices load: each price is a loading bar, and nothing is marked cheapest yet. */
  isLoading: boolean;
}

/** Every way to fill the crate, folded away until "Show all N bundles": how many of what, its price or "No price", and the word "Cheapest" on the least. */
export default function CrateBundleList({ bundles, isLoading }: CrateBundleListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <CappedList
      items={bundles}
      keyOf={(row) => row.bundle.item.id}
      isButtonNamed
      noun={CRATES_MESSAGES.bundlesNoun}
      preview={0}
      renderItem={(row) => {
        const price = crateBundlePriceText(row);
        return (
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, paddingVertical: spacing.xs, borderTopWidth: 1, borderColor: colors.border }}
            testID={CRATES_TEST_IDS.bundle}
          >
            <Text accessibilityLabel={String(row.bundle.count)} style={{ fontSize: fontSize.md, color: colors.foreground }}>
              {row.bundle.count} ×
            </Text>
            <ItemNameLink itemId={row.bundle.item.id} name={row.bundle.item.name} />
            <PriceSlot fontSize={fontSize.md} isLoading={isLoading} width={64}>
              <Text accessibilityLabel={price.spoken} style={{ fontSize: fontSize.md, color: row.cost === null ? colors.mutedForeground : colors.foreground, fontStyle: row.cost === null ? "italic" : "normal" }}>
                {price.text}
              </Text>
            </PriceSlot>
            {row.cheapest && !isLoading ? (
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: radius.md, backgroundColor: colors.muted }}
                testID={CRATES_TEST_IDS.cheapest}
              >
                <Check color={colors.foreground} size={ICON_SIZE} />
                <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: colors.foreground }}>{CRATE_CHEAPEST_LABEL}</Text>
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}
