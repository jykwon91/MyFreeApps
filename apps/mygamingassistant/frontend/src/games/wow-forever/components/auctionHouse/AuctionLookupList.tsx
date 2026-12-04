import { AUCTION_LOAD_COPY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { ReactNode } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import AuctionEmptyResults from "@/games/wow-forever/components/auctionHouse/AuctionEmptyResults";
import AuctionResults from "@/games/wow-forever/components/auctionHouse/AuctionResults";
import AuctionResultsNote from "@/games/wow-forever/components/auctionHouse/AuctionResultsNote";
import AuctionResultsSkeleton from "@/games/wow-forever/components/auctionHouse/AuctionResultsSkeleton";
import AuctionStaleBanner from "@/games/wow-forever/components/auctionHouse/AuctionStaleBanner";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import { categoryFilterActive, gearFilterActive } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionActiveFilters";
import { auctionEmptyMessage } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionEmptyMessage";
import { priceHouseLabel } from "@mygamingassistant/api-client/wow/prices/priceHouseLabel";
import type { AuctionPricesState } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import type { AuctionBisState } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionBisState";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import type { ItemCategoriesState } from "@mygamingassistant/api-client/wow/hooks/useItemCategories";
import type { ActiveAuctionFilter } from "@mygamingassistant/api-client/wow/types/auctionHouse/activeAuctionFilter";
import type { AuctionColumnSort } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionColumnSort";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import type { AuctionLookupResult } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionLookupResult";
import type { AuctionUpgrade } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionUpgrade";
import type { SortDirection } from "@mygamingassistant/api-client/wow/types/professionTiers/sortDirection";

interface AuctionLookupListProps {
  priceState: AuctionPricesState;
  gear: ClientItemsState;
  categories: ItemCategoriesState;
  /** The top picks; only asked for while the top-picks filter is on. */
  bis: AuctionBisState;
  filters: AuctionFilters;
  active: readonly ActiveAuctionFilter[];
  /** Null until the prices are in. */
  lookup: AuctionLookupResult | null;
  /** What the list is showing; the paging starts over when it changes. */
  resultsKey: string;
  professionLabel: string | null;
  onClear: () => void;
  /** Called when the user clicks a column header or the mobile sort control. */
  onColSort: (sort: AuctionColumnSort, dir: SortDirection) => void;
  /**
   * Per-row upgrade comparisons against the saved character's gear.
   * Null when no character is set or data is still loading.
   */
  upgradeMap: ReadonlyMap<number, AuctionUpgrade> | null;
}

/**
 * What sits under the filters: the prices' error or skeleton, the list (50 at a
 * time) or why it is empty. Changing a filter only swaps the rows; it never shows a spinner.
 */
export default function AuctionLookupList({ priceState, gear, categories, bis, filters, active, lookup, resultsKey, professionLabel, onClear, onColSort, upgradeMap }: AuctionLookupListProps) {
  const { status, prices, retry, retrying } = priceState;
  if (status === LOAD_STATUS.error) return <LoadErrorRetry message={AUCTION_LOAD_COPY.pricesError} onRetry={retry} retrying={retrying} />;
  if (!prices) return <AuctionResultsSkeleton />;
  if (prices.byId.size === 0) return <EmptyStateNote message={`No ${priceHouseLabel(prices)} auction prices yet.`} />;

  const needsGear = gearFilterActive(filters);
  const needsCategories = categoryFilterActive(filters);
  const needsBis = filters.bis !== null;
  const narrowed = filters.query.trim() !== "" || active.length > 0;
  let body: ReactNode;
  if (needsGear && gear.status === LOAD_STATUS.error) {
    body = <LoadErrorRetry message={AUCTION_LOAD_COPY.gearError} onRetry={gear.retry} retrying={gear.retrying} />;
  } else if (needsBis && bis.status === LOAD_STATUS.error) {
    body = <LoadErrorRetry message={AUCTION_LOAD_COPY.gearError} onRetry={bis.retry} retrying={bis.retrying} />;
  } else if (needsCategories && categories.status === LOAD_STATUS.error) {
    body = <LoadErrorRetry message={AUCTION_LOAD_COPY.categoryError} onRetry={categories.retry} retrying={categories.retrying} />;
  } else if (!lookup || (needsGear && gear.status !== LOAD_STATUS.ready) || (needsBis && bis.status !== LOAD_STATUS.ready) || (needsCategories && categories.status !== LOAD_STATUS.ready)) {
    body = <AuctionResultsSkeleton />;
  } else if (lookup.items.length === 0) {
    const message = auctionEmptyMessage({ query: filters.query, active, professionLabel });
    body = <AuctionEmptyResults message={message} onClear={active.length > 0 ? onClear : null} />;
  } else {
    body = (
      <AuctionResults
        items={lookup.items}
        resultsKey={resultsKey}
        bisPicks={needsBis && bis.status === LOAD_STATUS.ready ? bis.picks : null}
        note={(shown) => (
          <AuctionResultsNote total={lookup.items.length} shown={shown} narrowed={narrowed} professionLabel={professionLabel} notOnSale={lookup.notOnSale} />
        )}
        colSort={filters.colSort}
        colDir={filters.colDir}
        onColSort={onColSort}
        upgradeMap={upgradeMap}
      />
    );
  }

  return (
    <div className="space-y-3">
      <AuctionStaleBanner sourceUpdatedAt={prices.sourceUpdatedAt} />
      {body}
    </div>
  );
}
