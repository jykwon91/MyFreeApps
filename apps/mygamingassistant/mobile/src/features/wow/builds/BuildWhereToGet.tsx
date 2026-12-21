import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { useItemPage } from "@mygamingassistant/api-client/wow/hooks/useItemPage";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { ITEM_PAGE_RESULT } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResultKind";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SectionError } from "@platform/mobile";
import { BUILDS_MESSAGES } from "../../../constants/wowBuilds";
import ItemHowToGet from "../items/ItemHowToGet";
import ItemTooltipSkeleton from "../items/ItemTooltipSkeleton";

interface BuildWhereToGetProps {
  itemId: number;
  faction: PlayerFaction;
  level: number | null;
}

/** Every known way to get one item: the item page's "How to get it", in place. */
export default function BuildWhereToGet({ itemId, faction, level }: BuildWhereToGetProps) {
  const [{ zoneId }] = usePlayerSettings();
  const state = useItemPage(itemId);
  if (state.status === "loading") return <ItemTooltipSkeleton />;
  if (state.status === "error") {
    return (
      <SectionError
        isRetrying={state.retrying}
        message={BUILDS_COPY.whereToGetLoadError}
        onRetry={state.retry}
        retryLabel={BUILDS_MESSAGES.retry}
        retryingLabel={BUILDS_MESSAGES.retrying}
      />
    );
  }
  if (state.result.kind !== ITEM_PAGE_RESULT.found) return null;
  return <ItemHowToGet faction={faction} level={level} page={state.result.page} zoneId={zoneId} />;
}
