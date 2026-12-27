import { AUCTION_LOAD_COPY, FILTER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import { GEAR_SKELETON_CHIPS, LEVEL_FILTER_DECIMALS, MAX_FILTER_LEVEL, MIN_FILTER_LEVEL, SLOT_CHIPS, TYPE_CHIPS } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterOptions";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import { CollapsibleHeader, SectionError, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { View } from "react-native";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import FilterChipsSkeleton from "../../../components/filters/FilterChipsSkeleton";
import { CHARACTER_CHEVRON_SIZE } from "../../../constants/wowCharacter";
import { AUCTION_MESSAGES, AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import { auctionChipOptions, pickedChipId } from "../../../utils/auctionChipOptions";
import RangeFields from "../shared/RangeFields";

const SLOT_OPTIONS = auctionChipOptions(SLOT_CHIPS);
const TYPE_OPTIONS = auctionChipOptions(TYPE_CHIPS);

interface AuctionGearGroupProps {
  filters: AuctionFilters;
  onChange: (patch: Partial<AuctionFilters>) => void;
  /** The game's item list; asked for only once this group is open (or a gear filter is already on). */
  gear: ClientItemsState;
  isOpen: boolean;
  onToggle: () => void;
  /** Counted up when the filters are cleared, so text typed and not applied is dropped too. */
  clearToken: number;
}

/** Slot, armor/weapon type and required level: a folding group that loads the item list when opened. */
export default function AuctionGearGroup({ filters, onChange, gear, isOpen, onToggle, clearToken }: AuctionGearGroupProps) {
  const { colors, spacing } = useTheme();
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={{ gap: spacing.md }} testID={AUCTION_TEST_IDS.gearGroup}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />}
        actionLabel={FILTER_PANEL_COPY.gearToggle}
        isOpen={isOpen}
        onToggle={onToggle}
        title={FILTER_PANEL_COPY.gearToggle}
        titleSize="md"
      />
      {isOpen && gear.status === LOAD_STATUS.loading ? (
        <FilterChipsSkeleton count={GEAR_SKELETON_CHIPS} label={FILTER_PANEL_COPY.gearLoading} testID={AUCTION_TEST_IDS.gearSkeleton} />
      ) : null}
      {isOpen && gear.status === LOAD_STATUS.error ? (
        <SectionError
          isRetrying={gear.retrying}
          message={AUCTION_LOAD_COPY.gearError}
          onRetry={gear.retry}
          retryLabel={AUCTION_MESSAGES.retry}
          retryingLabel={AUCTION_MESSAGES.retrying}
        />
      ) : null}
      {isOpen && gear.status === LOAD_STATUS.ready ? (
        <View style={{ gap: spacing.xl }}>
          <FilterChipRow
            label={FILTER_PANEL_COPY.slot}
            onToggle={(value) => {
              const slot = pickedChipId(SLOT_CHIPS, value);
              if (slot) onChange({ slot: slot === filters.slot ? null : slot });
            }}
            options={SLOT_OPTIONS}
            selected={filters.slot ? [filters.slot] : []}
          />
          <FilterChipRow
            label={FILTER_PANEL_COPY.type}
            onToggle={(value) => onChange({ itemType: value === filters.itemType ? null : value })}
            options={TYPE_OPTIONS}
            selected={filters.itemType ? [filters.itemType] : []}
          />
          <RangeFields
            clearToken={clearToken}
            decimals={LEVEL_FILTER_DECIMALS}
            fromLabel={FILTER_PANEL_COPY.fromLevel}
            highest={MAX_FILTER_LEVEL}
            legend={FILTER_PANEL_COPY.level}
            lowest={MIN_FILTER_LEVEL}
            max={filters.maxLevel}
            min={filters.minLevel}
            onChange={(minLevel, maxLevel) => onChange({ minLevel, maxLevel })}
            testID={AUCTION_TEST_IDS.levelFields}
            toLabel={FILTER_PANEL_COPY.toLevel}
          />
        </View>
      ) : null}
    </View>
  );
}
