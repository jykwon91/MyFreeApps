import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { CLASS_MADE_NOTES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { hasSources } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import type { RaidPrepItem } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepItem";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_PAGE_PATH } from "../../../constants/wowFood";
import { PROFESSIONS_PAGE_PATH } from "../../../constants/wowProfessions";
import { RAID_PREP_MESSAGES } from "../../../constants/wowRaidPrep";
import { materialsPriceText } from "../../../utils/priceText";
import FoodSourceList from "../food/FoodSourceList";
import PreBisMaterials from "../preBis/PreBisMaterials";
import PriceRow from "../shared/PriceRow";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

export interface RaidSupplyContext {
  /** The recipes that make the crafted consumables; null while they load or when they didn't. */
  recipes: ReadonlyMap<number, CraftRecipe> | null;
  isLoadingRecipes: boolean;
  sources: SourceLookup;
  prices: AuctionPrices | null;
  player: PlayerSettings;
}

interface RaidSupplyHowToProps {
  itemId: number;
  item: RaidPrepItem;
  context: RaidSupplyContext;
}

/** How to get one consumable: cook it, craft it, or where it comes from. */
export default function RaidSupplyHowTo({ itemId, item, context }: RaidSupplyHowToProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { recipes, isLoadingRecipes, sources, prices, player } = context;
  const body = { fontSize: fontSize.md, color: colors.foreground };
  if (item.food) {
    return (
      <View>
        <Text style={body}>{RAID_PREP_COPY.cookIt}</Text>
        <WowLink fallback={<Text style={body}>{RAID_PREP_COPY.cookLink}</Text>} href={`${FOOD_PAGE_PATH}/${itemId}`}>
          {(open) => <TextLink label={RAID_PREP_COPY.cookLink} onPress={open} />}
        </WowLink>
      </View>
    );
  }
  if (item.craft) {
    const recipe = recipes?.get(item.craft.spell);
    const profession = item.craft.profession;
    return (
      <View style={{ gap: spacing.sm }}>
        <Text style={body}>{RAID_PREP_COPY.madeWith}</Text>
        <WowLink fallback={<Text style={body}>{profession}</Text>} href={`${PROFESSIONS_PAGE_PATH}?p=${profession}`}>
          {(open) => <TextLink label={profession} onPress={open} />}
        </WowLink>
        {recipe ? <PreBisMaterials reagents={recipe.reagents} /> : null}
        {isLoadingRecipes ? (
          <LoadingRegion label={RAID_PREP_MESSAGES.loadingRecipes} style={{ gap: spacing.xs }}>
            <Skeleton height={fontSize.md} width="60%" />
            <Skeleton height={fontSize.md} width="40%" />
          </LoadingRegion>
        ) : null}
        <ProvenanceBadge {...PRE_BIS_PROOF.recipe} />
        {recipe && prices ? <PriceRow label={RAID_PREP_COPY.materialsAtAuction} price={materialsPriceText(materialsCost(recipe.reagents, prices))} /> : null}
      </View>
    );
  }
  const note = CLASS_MADE_NOTES[itemId];
  if (note) return <Text style={body}>{note}</Text>;
  const found = sources.reagent(itemId);
  if (!hasSources(found)) return <Text style={body}>{RAID_PREP_COPY.notInData}</Text>;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={body}>{RAID_PREP_COPY.whereFrom}</Text>
      <ProvenanceBadge {...RAID_PREP_PROOF.howToGet} />
      <FoodSourceList faction={player.faction} level={player.level} preferEasySources sources={found} zoneId={player.zoneId} />
    </View>
  );
}
