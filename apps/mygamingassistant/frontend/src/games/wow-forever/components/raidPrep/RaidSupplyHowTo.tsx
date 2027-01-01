import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { Link } from "react-router-dom";
import FoodSourceList from "@/games/wow-forever/components/food/detail/FoodSourceList";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import MaterialsCostValue from "@/games/wow-forever/components/prices/MaterialsCostValue";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { CLASS_MADE_NOTES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { hasSources } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import type { RaidPrepItem } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepItem";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";

export interface RaidSupplyContext {
  recipes: ReadonlyMap<number, CraftRecipe>;
  sources: SourceLookup;
  prices: AuctionPrices | null;
  player: PlayerSettings;
}

interface RaidSupplyHowToProps {
  itemId: number;
  item: RaidPrepItem;
  context: RaidSupplyContext;
}

const LINK = "underline underline-offset-2";

/** How to get one consumable: cook it, craft it, or where it comes from. */
export default function RaidSupplyHowTo({ itemId, item, context }: RaidSupplyHowToProps) {
  const { recipes, sources, prices, player } = context;
  if (item.food) {
    return (
      <p>
        {RAID_PREP_COPY.cookIt} <Link to={`/wow-forever/food/${itemId}`} className={LINK}>{RAID_PREP_COPY.cookLink}</Link>.
      </p>
    );
  }
  if (item.craft) {
    const recipe = recipes.get(item.craft.spell);
    return (
      <div className="space-y-1">
        <p>
          {RAID_PREP_COPY.madeWith}{" "}
          <Link to={`/wow-forever/professions?p=${item.craft.profession}`} className={`capitalize ${LINK}`}>
            {item.craft.profession}
          </Link>
          {recipe ? (
            <>
              :{" "}
              {recipe.reagents.map((r, i) => (
                <span key={r.id}>
                  {i > 0 ? ", " : ""}
                  {r.count}x <ItemNameLink itemId={r.id} name={r.name} />
                </span>
              ))}
            </>
          ) : null}{" "}
          <ProvenanceBadge {...PRE_BIS_PROOF.recipe} />
        </p>
        {recipe && prices ? (
          <p className="grid grid-cols-[1fr_auto] gap-x-2">
            <span>{RAID_PREP_COPY.materialsAtAuction}</span>
            <MaterialsCostValue cost={materialsCost(recipe.reagents, prices)} />
          </p>
        ) : null}
      </div>
    );
  }
  const note = CLASS_MADE_NOTES[itemId];
  if (note) return <p>{note}</p>;
  const found = sources.reagent(itemId);
  if (!hasSources(found)) return <p>{RAID_PREP_COPY.notInData}</p>;
  return (
    <div className="space-y-2">
      <p>
        {RAID_PREP_COPY.whereFrom} <ProvenanceBadge {...RAID_PREP_PROOF.howToGet} />
      </p>
      <FoodSourceList sources={found} faction={player.faction} zoneId={player.zoneId} level={player.level} preferEasySources />
    </div>
  );
}
