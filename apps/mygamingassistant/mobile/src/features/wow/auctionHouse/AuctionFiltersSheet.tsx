import { FILTER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import { LISTINGS_CHIPS, QUALITY_CHIPS, QUANTITY_CHIPS } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterOptions";
import { choiceMinimum, pickedChoice } from "@mygamingassistant/api-client/wow/lib/auctionHouse/minChoice";
import { isAuctionQualityFilter } from "@mygamingassistant/api-client/wow/lib/auctionHouse/isAuctionQualityFilter";
import { toggleQuality } from "@mygamingassistant/api-client/wow/lib/auctionHouse/toggleQuality";
import type { AuctionGearData } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionGearData";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import { KeyboardAwareScroll, SheetHeader, SheetModal, useTheme } from "@platform/mobile";
import { useState } from "react";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { auctionChipOptions } from "../../../utils/auctionChipOptions";
import AuctionCategoryFilters from "./AuctionCategoryFilters";
import AuctionGearForFilters from "./AuctionGearForFilters";
import AuctionGearGroup from "./AuctionGearGroup";
import GoldRangeFields from "./GoldRangeFields";

const QUALITY_OPTIONS = auctionChipOptions(QUALITY_CHIPS);
const QUANTITY_OPTIONS = auctionChipOptions(QUANTITY_CHIPS);
const LISTINGS_OPTIONS = auctionChipOptions(LISTINGS_CHIPS);

interface AuctionFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: AuctionFilters;
  /** How many of the sheet's filters are on: Clear shows only when there are any. */
  activeCount: number;
  onChange: (patch: Partial<AuctionFilters>) => void;
  onClear: () => void;
  /** The gear, category and top-pick data the groups read, and the loads behind them. */
  data: AuctionGearData;
  isGearOpen: boolean;
  onToggleGear: () => void;
}

/** Who the gear is for with its top picks, the category, quality, the price range in gold, units on sale, auctions listing it, and the gear group. They apply as they are set; the gold boxes when they are left. */
export default function AuctionFiltersSheet({ isOpen, onClose, filters, activeCount, onChange, onClear, data, isGearOpen, onToggleGear }: AuctionFiltersSheetProps) {
  const { spacing } = useTheme();
  // Text a gold box refused never became a filter, so Clear tells the fields to drop it.
  const [timesCleared, setTimesCleared] = useState(0);
  function clearAll() {
    onClear();
    setTimesCleared((times) => times + 1);
  }
  const clear = { label: FILTER_MESSAGES.clear, onPress: clearAll };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[...(activeCount > 0 ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]} title={FILTER_MESSAGES.filters} />
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardDismissMode="on-drag">
        <AuctionGearForFilters
          bisLevel={data.bisLevel}
          classLabel={data.classLabel}
          bis={data.bis}
          clearToken={timesCleared}
          filters={filters}
          gear={data.gear}
          onChange={onChange}
          playerClass={data.playerClass}
          playerLevel={data.playerLevel}
        />
        <AuctionCategoryFilters categories={data.categories} filters={filters} onChange={onChange} />
        <FilterChipRow
          label={FILTER_PANEL_COPY.quality}
          onToggle={(value) => {
            if (isAuctionQualityFilter(value)) onChange({ qualities: toggleQuality(filters.qualities, value) });
          }}
          options={QUALITY_OPTIONS}
          selected={filters.qualities}
        />
        <GoldRangeFields clearToken={timesCleared} max={filters.maxGold} min={filters.minGold} onChange={(minGold, maxGold) => onChange({ minGold, maxGold })} />
        <FilterChipRow
          label={FILTER_PANEL_COPY.quantity}
          onToggle={(value) => onChange({ minQuantity: choiceMinimum(value, filters.minQuantity) })}
          options={QUANTITY_OPTIONS}
          selected={[pickedChoice(filters.minQuantity)]}
        />
        <FilterChipRow
          label={FILTER_PANEL_COPY.listings}
          onToggle={(value) => onChange({ minListings: choiceMinimum(value, filters.minListings) })}
          options={LISTINGS_OPTIONS}
          selected={[pickedChoice(filters.minListings)]}
        />
        <AuctionGearGroup clearToken={timesCleared} filters={filters} gear={data.gear} isOpen={isGearOpen} onChange={onChange} onToggle={onToggleGear} />
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
