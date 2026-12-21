import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { BUY_ONE_LABEL, craftedVerdict, materialsLabel, notCountedText } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import { craftedLeadText } from "@mygamingassistant/api-client/wow/lib/preBis/preBisWayText";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import type { CraftedBy } from "@mygamingassistant/api-client/wow/types/itemPages/craftedBy";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { PRE_BIS_ITEM_ICON_SIZE, PRE_BIS_MESSAGES } from "../../../constants/wowPreBis";
import { PRICE_MESSAGES } from "../../../constants/wowPrices";
import { auctionPriceText, materialsPriceText } from "../../../utils/preBisPrices";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import PreBisFact from "./PreBisFact";
import PreBisMaterials from "./PreBisMaterials";
import PreBisPriceRow from "./PreBisPriceRow";

interface PreBisCraftedProps {
  craft: CraftedBy;
  /** The crafted item when it can be bought from another player. */
  buyableId: number | null;
  pattern: { itemId: number; name: string } | null;
  /** How to get the pattern. */
  patternSources: ReactNode;
}

/** Make it, or have it made: skill, materials, and craft-vs-buy at auction prices. */
export default function PreBisCrafted({ craft, buyableId, pattern, patternSources }: PreBisCraftedProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { prices } = useAuctionPrices();
  const cost = prices ? materialsCost(craft.reagents, prices) : null;
  const buy = prices && buyableId !== null ? auctionCopper(prices, buyableId) : undefined;
  const verdict = cost && craft.reagents.length > 0 && buyableId !== null ? craftedVerdict(cost, buy, 1) : null;
  return (
    <View style={{ gap: spacing.sm }}>
      <PreBisFact tags={[PRE_BIS_PROOF.recipeSource]} text={`${craftedLeadText(craft)}.${buyableId === null ? PRE_BIS_COPY.craftedBound : ""}`}>
        {pattern ? <ItemNameWithIcon itemId={pattern.itemId} name={pattern.name} size={PRE_BIS_ITEM_ICON_SIZE} weight="400" /> : null}
      </PreBisFact>
      <PreBisMaterials reagents={craft.reagents} />
      <View style={{ alignSelf: "flex-start" }}>
        <ProvenanceBadge {...PRE_BIS_PROOF.recipe} />
      </View>
      {patternSources}
      {prices && cost ? (
        <View style={{ gap: spacing.xs }}>
          {craft.reagents.length > 0 ? <PreBisPriceRow label={materialsLabel(1)} note={notCountedText(cost)} noPrice={PRICE_MESSAGES.noPrice} price={materialsPriceText(cost)} /> : null}
          {buyableId !== null ? <PreBisPriceRow label={BUY_ONE_LABEL} noPrice={PRICE_MESSAGES.noPrice} price={auctionPriceText(buy)} /> : null}
          {verdict ? <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{verdict}</Text> : null}
          {pattern ? <PreBisPriceRow label={PRE_BIS_MESSAGES.atAuction(pattern.name)} noPrice={PRICE_MESSAGES.noPrice} price={auctionPriceText(auctionCopper(prices, pattern.itemId))} /> : null}
        </View>
      ) : null}
    </View>
  );
}
