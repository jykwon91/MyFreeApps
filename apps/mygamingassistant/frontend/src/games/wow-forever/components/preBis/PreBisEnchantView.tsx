import AuctionPriceValue from "@/games/wow-forever/components/prices/AuctionPriceValue";
import MaterialsCostValue from "@/games/wow-forever/components/prices/MaterialsCostValue";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import PreBisWayLine from "@/games/wow-forever/components/preBis/PreBisWayLine";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { formulaOf, learnSkill } from "@mygamingassistant/api-client/wow/lib/preBis/formulaOf";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import type { PreBisEnchant } from "@mygamingassistant/api-client/wow/types/preBis/preBisEnchant";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";

/** An enchant or oil: what it does, who can do it, where the formula comes from, and what the materials cost. */
export default function PreBisEnchantView({ enchant, plan }: { enchant: PreBisEnchant; plan: PreBisPlan }) {
  const { prices } = useAuctionPrices();
  const { recipe, formulaWays } = enchant;
  const formula = formulaOf(recipe.learn);
  const skill = learnSkill(recipe.learn);
  const made = recipe.creates;
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{recipe.name}</p>
      <p>
        {recipe.effect} <ProvenanceBadge {...PRE_BIS_PROOF.recipe} />
      </p>
      <p>
        {made ? "An enchanter makes it" : "An enchanter applies it"}
        {skill ? ` (skill ${skill})` : ""}
        {recipe.learn.source === "trainer" ? "; taught by enchanting trainers." : "."}
        {recipe.learn.source === "item" ? null : <ProvenanceBadge {...PRE_BIS_PROOF.recipeSource} />}
        {made ? (
          <>
            {" "}
            Or buy <ItemNameLink itemId={made.id} name={made.name} />: <AuctionPriceValue copper={prices ? auctionCopper(prices, made.id) : undefined} />
          </>
        ) : null}
      </p>
      <p>
        Materials:{" "}
        {recipe.reagents.map((r, i) => (
          <span key={r.id}>
            {i > 0 ? ", " : ""}
            {r.count}x <ItemNameLink itemId={r.id} name={r.name} />
          </span>
        ))}
        {prices ? (
          <>
            {" "}
            (<MaterialsCostValue cost={materialsCost(recipe.reagents, prices)} />)
          </>
        ) : null}
      </p>
      {formula ? (
        <div className="space-y-1">
          <p>
            Taught by <ItemNameLink itemId={formula.itemId} name={formula.name} />.{" "}
            {formula.bindsOnPickup ? "Binds when picked up, so you can't buy it: find an enchanter who already has it." : null}{" "}
            <ProvenanceBadge {...PRE_BIS_PROOF.recipeSource} />
          </p>
          {!formula.bindsOnPickup ? (
            <p>
              Formula at the auction house: <AuctionPriceValue copper={prices ? auctionCopper(prices, formula.itemId) : undefined} />
            </p>
          ) : null}
          {formulaWays.length === 0 ? <p>Where the formula comes from isn&apos;t known yet.</p> : null}
          {formulaWays.map((way, index) => (
            <PreBisWayLine key={`${way.kind}-${index}`} way={way} plan={plan} itemId={formula.itemId} buyable={!formula.bindsOnPickup} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
