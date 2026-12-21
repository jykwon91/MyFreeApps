import { useMemo } from "react";
import { Plus } from "lucide-react";
import { Button } from "@platform/ui";
import ClientDataFooter from "@/games/wow-forever/components/compare/ClientDataFooter";
import CompareDisclaimer from "@/games/wow-forever/components/compare/CompareDisclaimer";
import CompareResultPanel from "@/games/wow-forever/components/compare/CompareResultPanel";
import CompareSettingsBar from "@/games/wow-forever/components/compare/CompareSettingsBar";
import ItemCard from "@/games/wow-forever/components/compare/ItemCard";
import LootAddonCard from "@/games/wow-forever/components/compare/LootAddonCard";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { useCompareItems, MAX_COMPARE_ITEMS } from "@mygamingassistant/api-client/wow/hooks/useCompareItems";
import { useCompareSettings } from "@mygamingassistant/api-client/wow/hooks/useCompareSettings";
import { sameItemPositions } from "@mygamingassistant/api-client/wow/lib/sameItemPositions";
import { compareItems } from "@mygamingassistant/api-client/wow/scoring/compareItems";
import { describeWeights } from "@mygamingassistant/api-client/wow/scoring/describeWeights";

/** /wow-forever/compare — score 2+ items for a class/spec. Nothing is saved except the settings. */
export default function WowComparePage() {
  const [settings, updateSettings] = useCompareSettings();
  const { items, addItem, removeItem, replaceItem, canAdd, canRemove } = useCompareItems();
  const result = useMemo(() => compareItems(items, settings), [items, settings]);
  const sameAs = useMemo(() => sameItemPositions(items), [items]);

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-6xl">
      <WowPageHeader
        title={COMPARE_COPY.title}
        subtitle={COMPARE_COPY.subtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <CompareSettingsBar settings={settings} onChange={updateSettings} />
      <CompareDisclaimer />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {items.map((item, i) => (
          <ItemCard
            key={item.id}
            item={item}
            position={i + 1}
            canRemove={canRemove}
            classId={settings.classId}
            bracket={settings.bracket}
            sameAsPosition={sameAs[i]}
            onChange={replaceItem}
            onRemove={removeItem}
          />
        ))}
      </div>
      {canAdd ? (
        <Button variant="secondary" onClick={addItem}>
          <Plus className="h-4 w-4 mr-1 inline" aria-hidden />
          {COMPARE_COPY.addItem(MAX_COMPARE_ITEMS)}
        </Button>
      ) : null}
      <CompareResultPanel result={result} weightsLabel={describeWeights(settings, result.weightSource)} />
      <LootAddonCard />
      <ClientDataFooter />
    </div>
  );
}
