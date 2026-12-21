import { BOARD_SORT_OPTIONS, BOARD_STATUS_OPTIONS } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestBoard";
import { FEATURE_AREAS } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestEnums";
import { FEATURE_AREA_LABEL } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestLabels";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import type { BoardFilters as BoardFiltersState } from "@mygamingassistant/api-client/wow/types/featureRequests/boardFilters";
import { SEGMENT_ROLE, SegmentedControl, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import OptionPickerField from "../shared/OptionPickerField";
import ChoicePickerField from "./ChoicePickerField";

/** Four labels don't fit side by side at phone width ("Not planned" wraps), so the status is a picker like the area. */
const SORT_SEGMENTS = BOARD_SORT_OPTIONS.map(({ id, label }) => ({ value: id, label }));
const STATUS_SHEET_OPTIONS = BOARD_STATUS_OPTIONS.map(({ id, label }) => ({ value: id, label }));

interface BoardFiltersProps {
  filters: BoardFiltersState;
  onChange: (patch: Partial<BoardFiltersState>) => void;
}

/** The board's status, area and sort. All kept in the route, so Back and a shared link keep them. */
export default function BoardFilters({ filters, onChange }: BoardFiltersProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }} testID={SUGGEST_TEST_IDS.filters}>
      <OptionPickerField
        label={SUGGEST_UI.filterStatus}
        onChange={(status) => onChange({ status })}
        options={STATUS_SHEET_OPTIONS}
        value={filters.status}
      />
      <ChoicePickerField
        emptyLabel={SUGGEST_UI.allAreas}
        label={SUGGEST_UI.filterArea}
        labels={FEATURE_AREA_LABEL}
        onChange={(area) => onChange({ area: area ?? null })}
        options={FEATURE_AREAS}
        value={filters.area ?? undefined}
      />
      <SegmentedControl
        accessibilityLabel={SUGGEST_UI.filterSort}
        onChange={(sort) => onChange({ sort })}
        role={SEGMENT_ROLE.radio}
        segments={SORT_SEGMENTS}
        value={filters.sort}
      />
    </View>
  );
}
