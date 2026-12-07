import { useMemo } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import ChangeFeedList from "@/games/wow-forever/components/changes/ChangeFeedList";
import ChangeFeedSkeleton from "@/games/wow-forever/components/changes/ChangeFeedSkeleton";
import { CHANGE_CATEGORY_LABEL } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { CHANGE_INDEX } from "@mygamingassistant/api-client/wow/data/changes/changeIndex";
import { useChangeFeed } from "@mygamingassistant/api-client/wow/hooks/useChangeFeed";
import { loadChangeCategory } from "@mygamingassistant/api-client/wow/lib/changes/loadChangeCategory";
import { filterChanges } from "@mygamingassistant/api-client/wow/lib/changes/filterChanges";
import type { ChangeFilters } from "@mygamingassistant/api-client/wow/types/changes/changeFilters";

/** Skeleton while the category loads, a retry if it failed, the filtered rows once it's in. */
export default function ChangeFeedBody({ filters }: { filters: ChangeFilters }) {
  const state = useChangeFeed(filters.category, loadChangeCategory);
  const entries = useMemo(
    () => (state.status === "ready" ? filterChanges(state.entries, filters, CHANGE_INDEX.build) : []),
    [state, filters],
  );
  if (state.status === "error") {
    return <LoadErrorRetry message={CHANGES_COPY.loadError(CHANGE_CATEGORY_LABEL[filters.category])} onRetry={state.retry} retrying={state.retrying} />;
  }
  if (state.status === "loading") return <ChangeFeedSkeleton />;
  const listKey = `${filters.category}|${filters.classId ?? ""}|${filters.query}|${filters.sinceLastBuild}`;
  return <ChangeFeedList key={listKey} entries={entries} />;
}
