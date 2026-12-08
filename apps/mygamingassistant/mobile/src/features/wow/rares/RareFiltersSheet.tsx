import {
  RARE_FIT_LEVELS_ABOVE,
  RARE_FIT_LEVELS_BELOW,
  RARE_LEVEL_MAX,
  RARE_LEVEL_MIN,
  RARES_EMPTY,
} from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { toLevel } from "@mygamingassistant/api-client/wow/lib/rares/rareFilterParams";
import type { RareFilters } from "@mygamingassistant/api-client/wow/types/rares/rareFilters";
import { KeyboardAwareScroll, SheetHeader, SheetModal, SwitchRow, useTheme } from "@platform/mobile";
import { useState } from "react";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { RARES_MESSAGES, RARES_TEST_IDS } from "../../../constants/wowRares";
import { rareFilterBarChips } from "../../../utils/rareFilterBarChips";
import PlayerLevelField from "../shared/PlayerLevelField";
import RangeFields from "../shared/RangeFields";

interface RareFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: RareFilters;
  onChange: (patch: Partial<RareFilters>) => void;
  /** Told when "Your level" has been saved, so the count that follows is read out. */
  onLevelCommitted: () => void;
}

/**
 * The rare's level range, "Fits my level" with your level beside it, and "Confirmed in Forever". They apply as they are set; the
 * two level boxes and yours apply when the field is left, so a 3 typed on the way to 30 never counts. Your level is the player's
 * saved one, used on other pages too, so typing it over a selected character's makes it the page's own.
 */
export default function RareFiltersSheet({ isOpen, onClose, filters, onChange, onLevelCommitted }: RareFiltersSheetProps) {
  const { spacing } = useTheme();
  const [{ level }] = usePlayerSettings();
  // Text a range field refused never became a filter, so Clear tells the fields to drop it.
  const [timesCleared, setTimesCleared] = useState(0);
  const hasFilters = rareFilterBarChips(filters, level).length > 0;
  const clear = {
    label: FILTER_MESSAGES.clear,
    onPress: () => {
      onChange({ minLevel: null, maxLevel: null, fitsMyLevel: false, confirmedOnly: false });
      setTimesCleared((times) => times + 1);
    },
  };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[...(hasFilters ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]} title={FILTER_MESSAGES.filters} />
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardDismissMode="on-drag" testID={RARES_TEST_IDS.filters}>
        <RangeFields
          clearToken={timesCleared}
          fromLabel={RARES_MESSAGES.lowestLevel}
          highest={RARE_LEVEL_MAX}
          legend={RARES_MESSAGES.levelLegend}
          lowest={RARE_LEVEL_MIN}
          max={filters.maxLevel}
          min={filters.minLevel}
          onChange={(minLevel, maxLevel) => onChange({ minLevel: toLevel(minLevel), maxLevel: toLevel(maxLevel) })}
          testID={RARES_TEST_IDS.levelFields}
          toLabel={RARES_MESSAGES.highestLevel}
        />
        <PlayerLevelField clearToken={timesCleared} hint={RARES_MESSAGES.yourLevelHint} label={RARES_MESSAGES.yourLevel} onCommitted={onLevelCommitted} />
        <SwitchRow
          label={RARES_MESSAGES.fitsMyLevel(RARE_FIT_LEVELS_BELOW, RARE_FIT_LEVELS_ABOVE)}
          note={filters.fitsMyLevel && level === null ? RARES_EMPTY.noLevel : undefined}
          onValueChange={(fitsMyLevel) => onChange({ fitsMyLevel })}
          value={filters.fitsMyLevel}
        />
        <SwitchRow label={RARES_MESSAGES.confirmed} onValueChange={(confirmedOnly) => onChange({ confirmedOnly })} value={filters.confirmedOnly} />
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
