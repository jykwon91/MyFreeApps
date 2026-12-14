import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import VendorFilters from "@/games/wow-forever/components/vendors/VendorFilters";
import VendorResults from "@/games/wow-forever/components/vendors/VendorResults";
import VendorsSkeleton from "@/games/wow-forever/components/vendors/VendorsSkeleton";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { VENDOR_ITEMS_CHECK } from "@mygamingassistant/api-client/wow/data/vendors/vendorItemsCheck";
import { VENDORS_ALL_PARAM, VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useVendorData } from "@mygamingassistant/api-client/wow/hooks/useVendorData";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

/** /wow-forever/vendors — the vendors selling gear worth having for your class and level. */
export default function WowVendorsPage() {
  useDocumentTitle("Vendors · WoW Forever");
  const state = useVendorData();
  const [player, updatePlayer] = usePlayerSettings();
  const [params, setParams] = useWowSearchParams();
  const characterDefault = useCharacterReset();
  const showAll = params.get(VENDORS_ALL_PARAM) === "1";
  const level = player.level ?? levelCap();

  function setShowAll(next: boolean) {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next) out.set(VENDORS_ALL_PARAM, "1");
        else out.delete(VENDORS_ALL_PARAM);
        return out;
      },
      { replace: true },
    );
  }

  return (
    <div className="max-w-4xl space-y-4 p-4 sm:p-8">
      <WowPageHeader title={VENDOR_TEXT.title} subtitle={VENDOR_TEXT.subtitle} backTo="/wow-forever" backLabel="Back to WoW Forever" />
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {VENDOR_TEXT.note} <ProvenanceBadge provenance={PROVENANCE.noSource} /> <ProvenanceBadge provenance={PROVENANCE.client} />
      </p>
      <p className="text-sm text-muted-foreground" data-testid="vendor-api-check">
        {VENDOR_TEXT.apiCheck(VENDOR_ITEMS_CHECK)}
      </p>
      <VendorFilters
        classId={player.classId}
        faction={player.faction}
        level={player.level}
        showAll={showAll}
        characterDefault={characterDefault}
        onClassChange={(classId) => updatePlayer({ classId })}
        onFactionChange={(faction) => updatePlayer({ faction })}
        onLevelChange={(next) => updatePlayer({ level: next })}
        onShowAllChange={setShowAll}
      />
      {state.status === "error" ? <LoadErrorRetry message={VENDOR_TEXT.loadError} onRetry={state.retry} retrying={state.retrying} /> : null}
      {state.status === "loading" ? <VendorsSkeleton /> : null}
      {state.status === "ready" ? (
        <VendorResults state={state} classId={player.classId} faction={player.faction} level={level} showAll={showAll} />
      ) : null}
    </div>
  );
}
