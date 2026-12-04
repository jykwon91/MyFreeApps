import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import { AUCTION_PAGE_SIZE } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterOptions";

interface AuctionShowMoreProps {
  /** Items not shown yet. */
  remaining: number;
  onShowMore: () => void;
}

/** "Show 50 more" under a list that was cut short. */
export default function AuctionShowMore({ remaining, onShowMore }: AuctionShowMoreProps) {
  const next = Math.min(remaining, AUCTION_PAGE_SIZE);
  return (
    <button
      type="button"
      onClick={onShowMore}
      className="min-h-[44px] w-full rounded-md border bg-card px-4 text-sm font-medium hover:bg-muted/40 sm:w-auto"
      data-testid="auction-show-more"
    >
      Show {next} more
      <span className="text-muted-foreground"> ({formatWhole(remaining)} left)</span>
    </button>
  );
}
