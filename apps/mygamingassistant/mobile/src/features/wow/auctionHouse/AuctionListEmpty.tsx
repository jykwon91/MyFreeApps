import type { AuctionDataFailure } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionDataFailure";
import { LoadingRegion, SectionError } from "@platform/mobile";
import { AUCTION_MESSAGES, AUCTION_SKELETON_ROWS } from "../../../constants/wowAuctionHouse";
import type { AuctionListStatus } from "../../../types/AuctionListStatus";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import AuctionRowSkeleton from "./AuctionRowSkeleton";

interface AuctionListEmptyProps {
  status: Exclude<AuctionListStatus, "ready"> | "empty";
  /** "No PvP · Alliance auction prices yet." or "No items match these filters.": what to say for `noPrices` and `empty`. */
  message: string;
  /** What clearing would drop; null when no search or filter is on. */
  clearLabel: string | null;
  onClear: () => void;
  onRetryPrices: () => Promise<void>;
  /** `qualitiesError`: loads the icon map again, which holds the qualities. */
  onRetryIcons: () => void;
  retryingIcons: boolean;
  /** `dataError`: the gear, category or top-pick data a filter that is on needs, with its retry. */
  dataFailure: AuctionDataFailure | null;
}

/** What the list shows in place of rows: the loading outline, a retry in place, a house with no prices yet, or "no items match" with the button that clears what's set. */
export default function AuctionListEmpty({ status, message, clearLabel, onClear, onRetryPrices, onRetryIcons, retryingIcons, dataFailure }: AuctionListEmptyProps) {
  if (status === "loading") {
    return (
      <LoadingRegion label={AUCTION_MESSAGES.loading}>
        {Array.from({ length: AUCTION_SKELETON_ROWS }, (_, index) => (
          <AuctionRowSkeleton key={index} />
        ))}
      </LoadingRegion>
    );
  }
  if (status === "pricesError") {
    return <SectionError message={AUCTION_MESSAGES.pricesError} onRetry={onRetryPrices} retryLabel={AUCTION_MESSAGES.retry} retryingLabel={AUCTION_MESSAGES.retrying} />;
  }
  if (status === "qualitiesError") {
    return (
      <SectionError
        isRetrying={retryingIcons}
        message={AUCTION_MESSAGES.qualitiesError}
        onRetry={onRetryIcons}
        retryLabel={AUCTION_MESSAGES.retry}
        retryingLabel={AUCTION_MESSAGES.retrying}
      />
    );
  }
  if (status === "dataError" && dataFailure) {
    return (
      <SectionError
        isRetrying={dataFailure.retrying}
        message={dataFailure.message}
        onRetry={dataFailure.retry}
        retryLabel={AUCTION_MESSAGES.retry}
        retryingLabel={AUCTION_MESSAGES.retrying}
      />
    );
  }
  return <ListEmptyWithClear clearLabel={status === "empty" ? clearLabel : null} message={message} onClear={onClear} />;
}
