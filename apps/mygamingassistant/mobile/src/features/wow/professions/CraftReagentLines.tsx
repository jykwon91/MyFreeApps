import { matLineSummary } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { formatPrice, type PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftReagent } from "@mygamingassistant/api-client/wow/types/crafting";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_ICON_SIZE, PROFESSIONS_MESSAGES } from "../../../constants/wowProfessions";
import ItemNameLink from "../items/ItemNameLink";
import Disclosure from "../shared/Disclosure";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";
import MaterialSources from "./MaterialSources";

/** The one line under a material in a route row: how it is best got. */
const ROW_SUMMARY_PARTS = 1;

interface CraftReagentLinesProps {
  reagents: readonly CraftReagent[];
  /** How many times the route makes it: counts become totals ("24× Strange Dust · 1 per craft"). 1 = per craft. */
  crafts?: number;
  /** The prices the route's costs use, for "60c each". Null = no prices shown. */
  priceBook: PriceBook | null;
  place: CraftPlace;
  professionLabel: string;
}

/** "2× Bolt of Linen Cloth · 20c each": each material with its icon, its name opening the item's details, the price the route uses, how it is best got, and a line that opens every place to get it. */
export default function CraftReagentLines({ reagents, crafts = 1, priceBook, place, professionLabel }: CraftReagentLinesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const inAll = crafts > 1;
  return (
    <View style={{ gap: spacing.xs }}>
      {reagents.map((reagent) => {
        const price = priceBook?.item(reagent.id, reagent.name).price;
        const note = [inAll ? `${reagent.count} per craft` : null, price === undefined ? null : `${formatPrice(price)} each`].filter(Boolean).join(" · ");
        return (
          <View key={reagent.id}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <GameIcon icon={icons ? itemIcon(reagent.id, icons) : null} kind="item" size={PROFESSION_ICON_SIZE} />
              <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{`${reagent.count * crafts}×`}</Text>
              <ItemNameLink itemId={reagent.id} name={reagent.name} />
              {note ? <Text style={{ flexShrink: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>{`· ${note}`}</Text> : null}
            </View>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{matLineSummary(reagent.id, place, professionLabel, ROW_SUMMARY_PARTS)}</Text>
            <Disclosure label={PROFESSIONS_MESSAGES.whereToGet(reagent.name)}>
              <MaterialSources itemId={reagent.id} place={place} professionLabel={professionLabel} />
            </Disclosure>
          </View>
        );
      })}
    </View>
  );
}
