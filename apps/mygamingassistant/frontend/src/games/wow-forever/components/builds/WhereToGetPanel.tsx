import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import ItemHowToGet from "@/games/wow-forever/components/itemPages/ItemHowToGet";
import ItemTooltipSkeleton from "@/games/wow-forever/components/itemPages/ItemTooltipSkeleton";
import { useItemPage } from "@/games/wow-forever/hooks/useItemPage";
import { usePlayerSettings } from "@/games/wow-forever/hooks/usePlayerSettings";
import { ITEM_PAGE_RESULT } from "@/games/wow-forever/types/itemPages/itemPageResultKind";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";

interface WhereToGetPanelProps {
  itemId: number;
  faction: PlayerFaction;
  level: number | null;
}

/** Every known way to get one item — the item page's "How to get it", in place. */
export default function WhereToGetPanel({ itemId, faction, level }: WhereToGetPanelProps) {
  const [{ zoneId }] = usePlayerSettings();
  const state = useItemPage(itemId);
  if (state.status === "loading") return <ItemTooltipSkeleton />;
  if (state.status === "error") {
    return <LoadErrorRetry message="Couldn't load where this comes from." onRetry={state.retry} retrying={state.retrying} />;
  }
  if (state.result.kind !== ITEM_PAGE_RESULT.found) return null;
  return <ItemHowToGet page={state.result.page} faction={faction} zoneId={zoneId} level={level} />;
}
