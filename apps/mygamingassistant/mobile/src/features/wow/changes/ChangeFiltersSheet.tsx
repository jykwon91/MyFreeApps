import { CHANGE_INDEX } from "@mygamingassistant/api-client/wow/data/changes/changeIndex";
import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import type { ChangeFilters } from "@mygamingassistant/api-client/wow/types/changes/changeFilters";
import { SheetHeader, SheetModal, SheetScrollView, SwitchRow, useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { CHANGE_FILTERS_TEST_ID } from "../../../constants/wowChanges";
import { changeFilterChips, hasClassFilter } from "../../../utils/changeFilterChips";
import ClassChipRow from "../shared/ClassChipRow";

interface ChangeFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: ChangeFilters;
  onChange: (patch: Partial<ChangeFilters>) => void;
}

/**
 * The class, as chips inside the sheet (a picker would nest a second sheet), only in categories whose rows carry classes; and
 * "only what changed since build X", once a second refresh has given a build to compare with. They apply as they're set.
 */
export default function ChangeFiltersSheet({ isOpen, onClose, filters, onChange }: ChangeFiltersSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { previousBuild } = CHANGE_INDEX;
  const clear = { label: FILTER_MESSAGES.clear, onPress: () => onChange({ classId: null, sinceLastBuild: false }) };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader
        actions={[...(changeFilterChips(filters).length > 0 ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]}
        title={FILTER_MESSAGES.filters}
      />
      <SheetScrollView contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID={CHANGE_FILTERS_TEST_ID}>
        {hasClassFilter(filters.category) ? (
          <ClassChipRow label={CHANGES_COPY.classLegend} onSelect={(classId) => onChange({ classId })} selected={filters.classId} />
        ) : null}
        {previousBuild === null ? (
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CHANGES_COPY.sinceNote}</Text>
        ) : (
          <SwitchRow
            label={CHANGES_COPY.sinceLabel(previousBuild)}
            onValueChange={(sinceLastBuild) => onChange({ sinceLastBuild })}
            value={filters.sinceLastBuild}
          />
        )}
      </SheetScrollView>
    </SheetModal>
  );
}
