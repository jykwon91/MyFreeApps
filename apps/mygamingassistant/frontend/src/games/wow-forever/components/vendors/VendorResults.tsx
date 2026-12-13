import { useMemo } from "react";
import VendorSections from "@/games/wow-forever/components/vendors/VendorSections";
import PvpRankPanel from "@/games/wow-forever/components/vendors/PvpRankPanel";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { savedGearSpec } from "@mygamingassistant/api-client/wow/lib/auctionHouse/savedGearSpec";
import { characterClassId } from "@mygamingassistant/api-client/wow/lib/character/characterClassId";
import { verdictScoring } from "@mygamingassistant/api-client/wow/lib/itemCompare/verdictScoring";
import { buildVendorView } from "@mygamingassistant/api-client/wow/lib/vendors/buildVendorView";
import type { VendorDataState } from "@mygamingassistant/api-client/wow/types/vendors/vendorDataState";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface VendorResultsProps {
  state: Extract<VendorDataState, { status: "ready" }>;
  classId: WowClassId;
  faction: PlayerFaction;
  level: number;
  showAll: boolean;
}

/** The vendors for this viewer, compared with the selected character's gear when it is their class. */
export default function VendorResults({ state, classId, faction, level, showAll }: VendorResultsProps) {
  const { character, name } = useSelectedCharacter();
  const sameClass = character !== undefined && characterClassId(character.class_name) === classId;
  const compared = sameClass && character.items.length > 0 ? character : undefined;

  const view = useMemo(() => {
    const specId = savedGearSpec(classId);
    const worn = compared
      ? { character: compared, scoring: verdictScoring(classId, specId, level, state.list.clientBuild, state.gear.equipStats) }
      : null;
    return buildVendorView({
      data: state.vendors,
      list: state.list,
      gear: state.gear,
      viewer: { classId, specId, faction, level },
      worn,
      showAll,
    });
  }, [state, classId, faction, level, showAll, compared]);

  let comparing: string = VENDOR_TEXT.notCompared;
  if (compared && name) comparing = VENDOR_TEXT.compared(name);
  else if (character && name && !sameClass) comparing = VENDOR_TEXT.characterOtherClass(name);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground" data-testid="vendor-comparing">
        {comparing}
      </p>
      <VendorSections view={view} />
      <PvpRankPanel halls={state.vendors.halls} faction={faction} />
    </div>
  );
}
