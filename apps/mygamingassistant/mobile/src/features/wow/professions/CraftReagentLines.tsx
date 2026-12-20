import { formatPrice, type PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { CraftReagent } from "@mygamingassistant/api-client/wow/types/crafting";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_ICON_SIZE } from "../../../constants/wowProfessions";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface CraftReagentLinesProps {
  reagents: readonly CraftReagent[];
  /** How many times the route makes it: counts become totals ("24× Strange Dust · 1 per craft"). 1 = per craft. */
  crafts?: number;
  /** The prices the route's costs use, for "60c each". Null = no prices shown. */
  priceBook: PriceBook | null;
}

/** "2× Bolt of Linen Cloth · 20c each": each material with its icon, its name opening the item's details, and the price the route uses. */
export default function CraftReagentLines({ reagents, crafts = 1, priceBook }: CraftReagentLinesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const inAll = crafts > 1;
  return (
    <View>
      {reagents.map((reagent) => {
        const price = priceBook?.item(reagent.id, reagent.name).price;
        const note = [inAll ? `${reagent.count} per craft` : null, price === undefined ? null : `${formatPrice(price)} each`].filter(Boolean).join(" · ");
        return (
          <View key={reagent.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <GameIcon icon={icons ? itemIcon(reagent.id, icons) : null} kind="item" size={PROFESSION_ICON_SIZE} />
            <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{`${reagent.count * crafts}×`}</Text>
            <ItemNameLink itemId={reagent.id} name={reagent.name} />
            {note ? <Text style={{ flexShrink: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>{`· ${note}`}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}
