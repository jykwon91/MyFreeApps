import { AUCTION_LOAD_COPY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import { GEAR_FOR_COPY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionGearForCopy";
import { GEAR_SKELETON_CHIPS } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterOptions";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import { usableFilterOn } from "@mygamingassistant/api-client/wow/lib/auctionHouse/gearClass";
import type { AuctionBisState } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionBisState";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import { SectionError } from "@platform/mobile";
import FilterChipsSkeleton from "../../../components/filters/FilterChipsSkeleton";
import { AUCTION_MESSAGES, AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";

interface AuctionPicksStatusProps {
  filters: AuctionFilters;
  gear: ClientItemsState;
  bis: AuctionBisState;
}

/** Under the rank chips: the item list a class pick and the top picks start loading, while it loads or when it can't (the picks are worked out from the same files, so one retry covers both), so the sheet that covers the list still says what is happening. */
export default function AuctionPicksStatus({ filters, gear, bis }: AuctionPicksStatusProps) {
  const needsGear = filters.bis !== null || usableFilterOn(filters);
  const needsPicks = filters.bis !== null;
  if (needsGear && gear.status === LOAD_STATUS.error) {
    return (
      <SectionError
        isRetrying={gear.retrying}
        message={AUCTION_LOAD_COPY.gearError}
        onRetry={gear.retry}
        retryLabel={AUCTION_MESSAGES.retry}
        retryingLabel={AUCTION_MESSAGES.retrying}
      />
    );
  }
  if ((needsGear && gear.status === LOAD_STATUS.loading) || (needsPicks && bis.status === LOAD_STATUS.loading)) {
    return <FilterChipsSkeleton count={GEAR_SKELETON_CHIPS} label={GEAR_FOR_COPY.loadingPicks} testID={AUCTION_TEST_IDS.picksSkeleton} />;
  }
  return null;
}
