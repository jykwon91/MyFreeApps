import type { ReactNode } from "react";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import CraftedPrices from "@/games/wow-forever/components/itemPages/CraftedPrices";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { craftedLeadText } from "@mygamingassistant/api-client/wow/lib/preBis/preBisWayText";
import type { CraftedBy } from "@mygamingassistant/api-client/wow/types/itemPages/craftedBy";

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
  return (
    <div className="space-y-1">
      <p>
        {craftedLeadText(craft)}
        {pattern ? (
          <>
            {" "}
            (<ItemNameLink itemId={pattern.itemId} name={pattern.name} />)
          </>
        ) : null}
        .{buyableId === null ? PRE_BIS_COPY.craftedBound : ""} <ProvenanceBadge {...PRE_BIS_PROOF.recipeSource} />
      </p>
      <p>
        {PRE_BIS_COPY.materials}{" "}
        {craft.reagents.map((r, i) => (
          <span key={r.id}>
            {i > 0 ? ", " : ""}
            {r.count}x <ItemNameLink itemId={r.id} name={r.name} />
          </span>
        ))}{" "}
        <ProvenanceBadge {...PRE_BIS_PROOF.recipe} />
      </p>
      {patternSources}
      <CraftedPrices reagents={craft.reagents} itemId={buyableId} made={1} pattern={pattern ? { id: pattern.itemId, name: pattern.name } : null} />
    </div>
  );
}
