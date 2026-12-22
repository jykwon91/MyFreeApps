import { Link } from "react-router-dom";
import FarmCraftInfo from "@/games/wow-forever/components/farm/FarmCraftInfo";
import FarmOtherDrops from "@/games/wow-forever/components/farm/FarmOtherDrops";
import FarmOtherSources from "@/games/wow-forever/components/farm/FarmOtherSources";
import FarmRankedMobs from "@/games/wow-forever/components/farm/FarmRankedMobs";
import { DETAIL_LINK, DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { FARM_MATERIAL_NOTES, FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmAnchor } from "@mygamingassistant/api-client/wow/lib/farm/farmAnchor";
import { farmSectionLayout } from "@mygamingassistant/api-client/wow/lib/farm/farmSectionLayout";
import { farmNeededText, farmNeedText } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import { farmVerdict } from "@mygamingassistant/api-client/wow/lib/farm/farmVerdict";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import { FARM_METHOD } from "@mygamingassistant/api-client/wow/types/farm/farmMethod";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FarmMaterialSectionProps {
  material: FarmMaterial;
  farm: FarmLookup;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
  fitsOnly: boolean;
}

/** One material: how many, the short answer, then every way to get it. */
export default function FarmMaterialSection({ material, farm, faction, zoneId, level, fitsOnly }: FarmMaterialSectionProps) {
  const { id, name, drop, craft, sources } = material;
  const { method, hasRanked, hasOtherSources, mobsFirst, mobsAside, othersOpen } = farmSectionLayout(material, faction);
  const note = FARM_MATERIAL_NOTES[id];
  const neededText = farmNeededText(material);
  const ranked = hasRanked && drop ? (
    <FarmRankedMobs material={material} drop={drop} farm={farm} faction={faction} level={level} fitsOnly={fitsOnly} />
  ) : null;
  const otherSources = hasOtherSources ? (
    <FarmOtherSources sources={sources} faction={faction} zoneId={zoneId} level={level} />
  ) : null;
  const headingId = `${farmAnchor(id)}-name`;
  return (
    <section id={farmAnchor(id)} aria-labelledby={headingId} className={`scroll-mt-4 ${DETAIL_SECTION}`} data-testid="farm-material">
      <header className="space-y-1">
        <h2 id={headingId} className="flex flex-wrap items-center gap-x-2 text-lg font-semibold">
          <span className="inline-flex items-center">
            <ItemIcon itemId={id} size={24} />
            {name}
          </span>
          <span className="text-sm font-normal text-muted-foreground">{farmNeedText(material.need)}</span>
        </h2>
        {neededText ? <p className="text-xs text-muted-foreground">{neededText}</p> : null}
        <p className="text-sm" data-testid="farm-verdict">
          {farmVerdict(material, { faction, zoneId, level }, fitsOnly)}
          {method === FARM_METHOD.unknown || method === FARM_METHOD.make ? null : (
            <>
              {" "}
              <ProvenanceBadge provenance={PROVENANCE.classic} />
            </>
          )}
        </p>
        {note ? (
          <p className="text-sm text-muted-foreground">
            {note.text}{" "}
            <Link to={note.to} className={DETAIL_LINK}>
              {note.linkLabel}
            </Link>
          </p>
        ) : null}
      </header>
      {craft ? <FarmCraftInfo material={material} craft={craft} /> : null}
      {mobsFirst ? ranked : null}
      {otherSources}
      {!mobsFirst && ranked && !mobsAside ? ranked : null}
      {ranked && mobsAside ? (
        <details>
          <summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-medium marker:text-muted-foreground sm:min-h-0 sm:py-1">
            {FARM_TEXT.vendorMobs}
          </summary>
          <div className="pt-2">{ranked}</div>
        </details>
      ) : null}
      {drop ? (
        <FarmOtherDrops
          key={faction}
          name={name}
          drop={drop}
          farm={farm}
          faction={faction}
          level={level}
          defaultOpen={othersOpen}
        />
      ) : null}
    </section>
  );
}
