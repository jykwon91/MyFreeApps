import { FILTER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import { GOLD_FILTER_DECIMALS, MAX_FILTER_GOLD, MIN_FILTER_GOLD } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterOptions";
import { AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import RangeFields from "../shared/RangeFields";

interface GoldRangeFieldsProps {
  min: number | null;
  max: number | null;
  onChange: (min: number | null, max: number | null) => void;
  /** Counted up when the filters are cleared, so text typed and not applied is dropped too. */
  clearToken: number;
}

/** The market value range, in gold with up to four decimals (whole copper); a number outside the range is refused as it is typed. A backwards pair is read low to high by the list. */
export default function GoldRangeFields({ min, max, onChange, clearToken }: GoldRangeFieldsProps) {
  return (
    <RangeFields
      clearToken={clearToken}
      decimals={GOLD_FILTER_DECIMALS}
      fromLabel={FILTER_PANEL_COPY.fromGold}
      highest={MAX_FILTER_GOLD}
      legend={FILTER_PANEL_COPY.price}
      lowest={MIN_FILTER_GOLD}
      max={max}
      min={min}
      onChange={onChange}
      testID={AUCTION_TEST_IDS.goldFields}
      toLabel={FILTER_PANEL_COPY.toGold}
    />
  );
}
