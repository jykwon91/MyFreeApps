import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import { EVERY_FAMILY_VALUE } from "../../../constants/wowHunterPets";
import ChoiceField from "./ChoiceField";

interface FamilyFieldProps {
  families: readonly HunterFamily[];
  family: HunterFamily | null;
  onChange: (slug: string | null) => void;
}

/** Which family the list is narrowed to. */
export default function FamilyField({ families, family, onChange }: FamilyFieldProps) {
  const options = [{ value: EVERY_FAMILY_VALUE, label: HUNTER_PETS_COPY.everyFamily }, ...families.map((each) => ({ value: each.slug, label: each.name }))];
  return (
    <ChoiceField
      label={HUNTER_PETS_COPY.familyLabel}
      onSelect={(slug) => onChange(slug || null)}
      options={options}
      value={family?.slug ?? EVERY_FAMILY_VALUE}
    />
  );
}
