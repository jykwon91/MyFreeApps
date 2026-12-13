import type { ReactNode } from "react";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import CraftedPrices from "@/games/wow-forever/components/itemPages/CraftedPrices";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { professionLabel } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedText";
import type { CraftedBy } from "@mygamingassistant/api-client/wow/types/itemPages/craftedBy";

interface PreBisCraftedProps {
  craft: CraftedBy;
  /** The crafted item when it can be bought from another player. */
  buyableId: number | null;
  pattern: { itemId: number; name: string } | null;
  /** How to get the pattern. */
  patternSources: ReactNode;
}

function learnt(learn: string): string {
  if (learn === "item") return "from a recipe";
  if (learn === "trainer") return "from a trainer";
  if (learn === "start") return "with the profession";
  return learn ? `from a ${learn}` : "source not known";
}

/** Make it, or have it made: skill, materials, and craft-vs-buy at auction prices. */
export default function PreBisCrafted({ craft, buyableId, pattern, patternSources }: PreBisCraftedProps) {
  return (
    <div className="space-y-1">
      <p>
        Crafted: {professionLabel(craft.profession)} {craft.skill}, learned {learnt(craft.learn)}
        {pattern ? (
          <>
            {" "}
            (<ItemNameLink itemId={pattern.itemId} name={pattern.name} />)
          </>
        ) : null}
        .{buyableId === null ? " Binds when picked up, so you need the profession yourself." : ""} <ProvenanceBadge {...PRE_BIS_PROOF.recipeSource} />
      </p>
      <p>
        Materials:{" "}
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
