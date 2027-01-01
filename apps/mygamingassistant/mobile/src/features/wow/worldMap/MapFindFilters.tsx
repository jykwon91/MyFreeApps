import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { SERVICE_KIND } from "@mygamingassistant/api-client/wow/data/worldMap/serviceKinds";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { FindFiltersState } from "@mygamingassistant/api-client/wow/hooks/useFindFilters";
import { findFilterGroups } from "@mygamingassistant/api-client/wow/worldMap/serviceFilters";
import { LoadingButton, SwitchRow, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { View } from "react-native";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import OptionPickerField from "../shared/OptionPickerField";

interface MapFindFiltersProps {
  classId: WowClassId;
  find: FindFiltersState;
  /** Paging starts again when what's found changes. */
  onChanged: () => void;
}

/** What Find looks for (as the website's picker, its everyday set first), and whose. */
export default function MapFindFilters({ classId, find, onChanged }: MapFindFiltersProps) {
  const { spacing } = useTheme();
  const { filters } = find;
  const options = useMemo(
    () => findFilterGroups(classId).flatMap((group) => group.filters.map((filter) => ({ value: filter.id, label: filter.label }))),
    [classId],
  );
  function update(patch: Parameters<FindFiltersState["update"]>[0]) {
    find.update(patch);
    onChanged();
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <OptionPickerField label={MAP_MESSAGES.findLabel} onChange={(findFilterId) => update({ findFilterId })} options={options} value={filters.findFilterId} />
      {filters.findFilterId === SERVICE_KIND.classTrainer ? (
        <SwitchRow label={WORLD_MAP_COPY.showAllClasses} onValueChange={(showAllClasses) => update({ showAllClasses })} value={filters.showAllClasses} />
      ) : null}
      <SwitchRow label={WORLD_MAP_COPY.includeOtherFaction} onValueChange={(includeOtherFaction) => update({ includeOtherFaction })} value={filters.includeOtherFaction} />
      {find.atDefaults ? null : (
        <LoadingButton
          onPress={() => {
            find.reset();
            onChanged();
          }}
          variant="ghost"
        >
          {WORLD_MAP_COPY.resetFilters}
        </LoadingButton>
      )}
    </View>
  );
}
