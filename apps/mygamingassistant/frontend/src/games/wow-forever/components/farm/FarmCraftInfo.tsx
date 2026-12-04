import { ArrowDown } from "lucide-react";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import ItemCountList from "@/games/wow-forever/components/shared/ItemCountList";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmAnchor } from "@mygamingassistant/api-client/wow/lib/farm/farmAnchor";
import type { FarmCraft } from "@mygamingassistant/api-client/wow/types/farm/farmCraft";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

function lead({ own, profession }: FarmCraft): string {
  if (own) return "You can make it yourself";
  return profession ? `${profession} makes it` : "It can be crafted";
}

/** How the material is crafted; when its ingredients have sections of their own, links down to them. */
export default function FarmCraftInfo({ material, craft }: { material: FarmMaterial; craft: FarmCraft }) {
  const makes = craft.count > 1 ? ` (makes ${craft.count})` : "";
  const how = (
    <>
      {craft.recipe && craft.recipe !== material.name ? `${craft.recipe}: ` : null}
      <ItemCountList items={craft.reagents} separator=" + " countMark=" ×" />
      {makes}
    </>
  );
  return (
    <div className="space-y-1" data-testid="farm-craft">
      <p className="text-sm">
        <span className="font-medium">{lead(craft)}.</span> <ProvenanceBadge provenance={PROVENANCE.client} />
      </p>
      {material.expanded ? (
        <>
          <p className="text-sm">{how}</p>
          <p className="flex flex-wrap gap-x-4">
            {craft.reagents.map((r) => (
              <a key={r.id} href={`#${farmAnchor(r.id)}`} className={DETAIL_LINK}>
                <ArrowDown className="h-4 w-4" aria-hidden />
                <ItemIcon itemId={r.id} />
                {r.name}
              </a>
            ))}
          </p>
        </>
      ) : (
        <details className="text-sm">
          <summary className="min-h-[44px] cursor-pointer py-2.5 marker:text-muted-foreground sm:min-h-0 sm:py-1">What goes into it</summary>
          <p className="pt-1">{how}</p>
        </details>
      )}
      {material.loop ? <p className="text-sm text-muted-foreground">{FARM_TEXT.loop}</p> : null}
    </div>
  );
}
