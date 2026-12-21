import ChoiceSelect from "@/games/wow-forever/components/shared/ChoiceSelect";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { BOARD_SORT_OPTIONS, BOARD_STATUS_OPTIONS } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestBoard";
import { FEATURE_AREAS } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestEnums";
import { FEATURE_AREA_LABEL } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestLabels";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import type { BoardFilters } from "@mygamingassistant/api-client/wow/types/featureRequests/boardFilters";

interface FeatureRequestFiltersProps {
  filters: BoardFilters;
  onChange: (patch: Partial<BoardFilters>) => void;
}

/** The board's status chips, then the area select and the sort toggle side by side. All kept in the URL. */
export default function FeatureRequestFilters({ filters, onChange }: FeatureRequestFiltersProps) {
  return (
    <div className="space-y-2" data-section="filters">
      <div className="overflow-x-auto">
        <SegmentedToggle
          label={SUGGEST_UI.filterStatus}
          options={BOARD_STATUS_OPTIONS}
          value={filters.status}
          onChange={(status) => onChange({ status })}
        />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-40">
          <ChoiceSelect
            id="feature-request-area"
            label={SUGGEST_UI.filterArea}
            options={FEATURE_AREAS}
            labels={FEATURE_AREA_LABEL}
            value={filters.area ?? undefined}
            onChange={(area) => onChange({ area: area ?? null })}
            emptyLabel={SUGGEST_UI.allAreas}
          />
        </div>
        <SegmentedToggle
          label={SUGGEST_UI.filterSort}
          options={BOARD_SORT_OPTIONS}
          value={filters.sort}
          onChange={(sort) => onChange({ sort })}
        />
      </div>
    </div>
  );
}
