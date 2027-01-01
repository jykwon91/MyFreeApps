import { bisLegend } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionBisCopy";
import { BIS_CHIPS, BIS_OFF_CHIP_ID } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionBisOptions";
import { bisLevelHint, GEAR_FOR_COPY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionGearForCopy";
import { MAX_FILTER_LEVEL, MIN_FILTER_LEVEL } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterOptions";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { bisLevelPatch } from "@mygamingassistant/api-client/wow/lib/auctionHouse/bisLevelPatch";
import { bisPatch } from "@mygamingassistant/api-client/wow/lib/auctionHouse/bisPatch";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import type { AuctionBisState } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionBisState";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import NumberField from "../../../components/NumberField";
import { AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import { auctionChipOptions, pickedChipId } from "../../../utils/auctionChipOptions";
import AuctionPicksStatus from "./AuctionPicksStatus";
import ClassChipRow from "../shared/ClassChipRow";

const BIS_OPTIONS = auctionChipOptions(BIS_CHIPS);

interface AuctionGearForFiltersProps {
  filters: AuctionFilters;
  onChange: (patch: Partial<AuctionFilters>) => void;
  playerClass: WowClassId;
  /** Whose picks they are: the picked class's name, else the player's. */
  classLabel: string;
  /** The level the top picks are for (the player's, or the link's). */
  bisLevel: number;
  /** The player's saved level (else 60), said under the empty level box. */
  playerLevel: number;
  /** The item list and top picks the class and rank chips start loading. */
  gear: ClientItemsState;
  bis: AuctionBisState;
  /** Counted up when the filters are cleared, so a level typed and not applied is dropped too. */
  clearToken: number;
}

/** Which class the gear is for (none = any), at what level, and its #1/#2/#3 picks. */
export default function AuctionGearForFilters({ filters, onChange, playerClass, classLabel, bisLevel, playerLevel, clearToken, gear, bis }: AuctionGearForFiltersProps) {
  const { spacing } = useTheme();
  const picked = filters.classId ?? (filters.usable ? playerClass : null);
  return (
    <View style={{ gap: spacing.xl }} testID={AUCTION_TEST_IDS.gearFor}>
      <ClassChipRow label={GEAR_FOR_COPY.label} onSelect={(classId) => onChange({ classId, usable: false })} selected={picked} />
      <NumberField
        clearToken={clearToken}
        commitOn="end"
        hint={bisLevelHint(playerLevel)}
        invalidMessage={GEAR_FOR_COPY.levelHint}
        label={GEAR_FOR_COPY.level}
        max={MAX_FILTER_LEVEL}
        min={MIN_FILTER_LEVEL}
        onChange={(level) => {
          const patch = bisLevelPatch(level === null ? "" : String(level), filters.bis);
          if (patch) onChange(patch);
        }}
        value={filters.bisLevel}
      />
      <FilterChipRow
        label={bisLegend(bisLevel, classLabel)}
        onToggle={(value) => {
          const chip = pickedChipId(BIS_CHIPS, value);
          if (chip) onChange(bisPatch(chip, filters.bis));
        }}
        options={BIS_OPTIONS}
        selected={[filters.bis === null ? BIS_OFF_CHIP_ID : `${filters.bis}`]}
      />
      <AuctionPicksStatus bis={bis} filters={filters} gear={gear} />
    </View>
  );
}
