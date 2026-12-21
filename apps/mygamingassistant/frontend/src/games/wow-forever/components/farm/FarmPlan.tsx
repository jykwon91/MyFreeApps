import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import FarmMaterialSection from "@/games/wow-forever/components/farm/FarmMaterialSection";
import FarmPlayerInputs from "@/games/wow-forever/components/farm/FarmPlayerInputs";
import GuideSectionNav from "@/games/wow-forever/components/shared/GuideSectionNav";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import { FARM_METHOD_LABEL, FARM_PARAMS, FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useScrollToHash } from "@/games/wow-forever/hooks/useScrollToHash";
import { farmChipLabel } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import { buildFarmPlan } from "@mygamingassistant/api-client/wow/lib/farm/buildFarmPlan";
import { farmAnchor } from "@mygamingassistant/api-client/wow/lib/farm/farmAnchor";
import { farmMethod } from "@mygamingassistant/api-client/wow/lib/farm/farmVerdict";
import type { FarmData } from "@mygamingassistant/api-client/wow/types/farm/farmData";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";

/** One recipe's materials, each with where to get it, and a strip to jump between them. */
export default function FarmPlan({ entry, data }: { entry: RecipeEntry; data: FarmData }) {
  const [player, updatePlayer] = usePlayerSettings();
  const [params, setParams] = useSearchParams();
  const fitsOnly = params.get(FARM_PARAMS.fits) === "1";
  const materials = useMemo(() => buildFarmPlan({ entry, data, faction: player.faction }), [entry, data, player.faction]);
  useScrollToHash(true);

  function setFitsOnly(next: boolean) {
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next) updated.set(FARM_PARAMS.fits, "1");
        else updated.delete(FARM_PARAMS.fits);
        return updated;
      },
      { replace: true },
    );
  }

  return (
    <div className="space-y-4">
      <FarmPlayerInputs player={player} onChange={updatePlayer} fitsOnly={fitsOnly} onFitsOnly={setFitsOnly} />
      <p className="text-xs text-muted-foreground">{FARM_TEXT.recipeAmounts}</p>
      <GuideSectionNav
        label={FARM_TEXT.jumpLabel}
        oneRow
        sections={materials.map((m) => ({
          id: farmAnchor(m.id),
          label: farmChipLabel(m),
          icon: <ItemIcon itemId={m.id} />,
          detail: FARM_METHOD_LABEL[farmMethod(m, player.faction)],
        }))}
      />
      {materials.map((material) => (
        <FarmMaterialSection
          key={material.id}
          material={material}
          farm={data.farm}
          faction={player.faction}
          zoneId={player.zoneId}
          level={player.level}
          fitsOnly={fitsOnly}
        />
      ))}
    </div>
  );
}
