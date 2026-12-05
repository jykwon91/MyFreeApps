import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { BEAST_SORT, DEFAULT_BEAST_SORT } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import type { BeastFilters } from "@mygamingassistant/api-client/wow/types/hunterPets/beastFilters";
import type { BeastSort } from "@mygamingassistant/api-client/wow/types/hunterPets/beastSort";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { EVERY_FAMILY_VALUE } from "../../../constants/wowHunterPets";
import { BEAST_SORT_OPTIONS, beastFamilyOptions, beastFilterChips } from "../../../utils/beastFilterChips";

interface BeastFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  families: readonly HunterFamily[];
  family: HunterFamily | null;
  sort: BeastSort;
  onChange: (patch: Partial<BeastFilters>) => void;
}

/** Which family the beasts are narrowed to and what order they're in. Both apply as they're picked. */
export default function BeastFiltersSheet({ isOpen, onClose, families, family, sort, onChange }: BeastFiltersSheetProps) {
  const { spacing } = useTheme();
  const clear = { label: FILTER_MESSAGES.clear, onPress: () => onChange({ family: null, sort: DEFAULT_BEAST_SORT }) };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader
        actions={[...(beastFilterChips(family, sort).length > 0 ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]}
        title={FILTER_MESSAGES.filters}
      />
      <SheetScrollView contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}>
        <FilterChipRow
          label={HUNTER_PETS_COPY.sortLabel}
          onToggle={(value) => onChange({ sort: Object.values(BEAST_SORT).find((each) => each === value) ?? DEFAULT_BEAST_SORT })}
          options={BEAST_SORT_OPTIONS}
          selected={[sort]}
        />
        <FilterChipRow
          label={HUNTER_PETS_COPY.familyLabel}
          onToggle={(value) => onChange({ family: value === family?.slug ? null : value || null })}
          options={beastFamilyOptions(families)}
          selected={[family?.slug ?? EVERY_FAMILY_VALUE]}
        />
      </SheetScrollView>
    </SheetModal>
  );
}
