import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { materialsLabel, notCountedText } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import { enchanterLine } from "@mygamingassistant/api-client/wow/lib/preBis/preBisEnchantText";
import { formulaOf, learnSkill } from "@mygamingassistant/api-client/wow/lib/preBis/formulaOf";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import type { PreBisEnchant } from "@mygamingassistant/api-client/wow/types/preBis/preBisEnchant";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_ITEM_ICON_SIZE, PRE_BIS_MESSAGES } from "../../../constants/wowPreBis";
import { PRICE_MESSAGES } from "../../../constants/wowPrices";
import { auctionPriceText, materialsPriceText } from "../../../utils/preBisPrices";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import GameIcon from "../shared/GameIcon";
import PreBisFact from "./PreBisFact";
import PreBisMaterials from "./PreBisMaterials";
import PreBisPriceRow from "./PreBisPriceRow";
import PreBisWayLine from "./PreBisWayLine";

/** An enchant or oil: what it does, who can do it, where the formula comes from, and what the materials cost. */
export default function PreBisEnchantView({ enchant, plan }: { enchant: PreBisEnchant; plan: PreBisPlan }) {
  const { colors, spacing, fontSize } = useTheme();
  const { prices } = useAuctionPrices();
  const icons = useWowIconFile();
  const { recipe, formulaWays } = enchant;
  const formula = formulaOf(recipe.learn);
  const made = recipe.creates;
  const body = { fontSize: fontSize.md, color: colors.foreground };
  const cost = prices ? materialsCost(recipe.reagents, prices) : null;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <GameIcon icon={icons.status === "ready" ? recipeIcon(recipe, icons.data) : null} kind="recipe" size={PRE_BIS_ITEM_ICON_SIZE} />
        <Text style={{ flex: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{recipe.name}</Text>
      </View>
      {recipe.effect ? <PreBisFact tags={[PRE_BIS_PROOF.recipe]} text={recipe.effect} /> : null}
      <PreBisFact tags={recipe.learn.source === "item" ? [] : [PRE_BIS_PROOF.recipeSource]} text={enchanterLine(Boolean(made), learnSkill(recipe.learn), recipe.learn)}>
        {made ? (
          <>
            <Text style={body}>{PRE_BIS_COPY.orBuy}</Text>
            <ItemNameWithIcon itemId={made.id} name={made.name} size={PRE_BIS_ITEM_ICON_SIZE} />
            {prices ? <PreBisPriceRow label={PRE_BIS_MESSAGES.auctionRow} noPrice={PRICE_MESSAGES.noPrice} price={auctionPriceText(auctionCopper(prices, made.id))} /> : null}
          </>
        ) : null}
      </PreBisFact>
      <PreBisMaterials reagents={recipe.reagents} />
      {cost ? <PreBisPriceRow label={materialsLabel(1)} note={notCountedText(cost)} noPrice={PRICE_MESSAGES.noPrice} price={materialsPriceText(cost)} /> : null}
      {formula ? (
        <View style={{ gap: spacing.sm }}>
          <PreBisFact tags={[PRE_BIS_PROOF.recipeSource]} text={PRE_BIS_COPY.taughtBy}>
            <ItemNameWithIcon itemId={formula.itemId} name={formula.name} size={PRE_BIS_ITEM_ICON_SIZE} />
            {formula.bindsOnPickup ? <Text style={body}>{PRE_BIS_COPY.formulaBound}</Text> : null}
          </PreBisFact>
          {!formula.bindsOnPickup && prices ? <PreBisPriceRow label={PRE_BIS_COPY.formulaAuction} noPrice={PRICE_MESSAGES.noPrice} price={auctionPriceText(auctionCopper(prices, formula.itemId))} /> : null}
          {formulaWays.length === 0 ? <Text style={body}>{PRE_BIS_COPY.formulaUnknown}</Text> : null}
          {formulaWays.map((way, index) => (
            <PreBisWayLine buyable={!formula.bindsOnPickup} itemId={formula.itemId} key={`${way.kind}-${index}`} plan={plan} way={way} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
