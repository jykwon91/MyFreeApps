import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import { EVERY_FAMILY_VALUE } from "../../../constants/wowHunterPets";
import { beastFamilyOptions } from "../../../utils/beastFilterChips";
import OptionPickerField from "../shared/OptionPickerField";

interface FamilyFieldProps {
  families: readonly HunterFamily[];
  family: HunterFamily | null;
  onChange: (slug: string | null) => void;
}

/** Which family the abilities are narrowed to: a field that shows it and opens the others in a sheet. */
export default function FamilyField({ families, family, onChange }: FamilyFieldProps) {
  return (
    <OptionPickerField
      label={HUNTER_PETS_COPY.familyLabel}
      onChange={(slug) => onChange(slug || null)}
      options={beastFamilyOptions(families)}
      value={family?.slug ?? EVERY_FAMILY_VALUE}
    />
  );
}
