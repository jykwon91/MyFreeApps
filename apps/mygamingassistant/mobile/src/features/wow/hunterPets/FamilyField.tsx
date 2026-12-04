import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import ChoiceField from "./ChoiceField";

/** The sheet's value for no family: no family's slug is empty. */
const EVERY_FAMILY = "";

interface FamilyFieldProps {
  families: readonly HunterFamily[];
  family: HunterFamily | null;
  onChange: (slug: string | null) => void;
}

/** Which family the list is narrowed to. */
export default function FamilyField({ families, family, onChange }: FamilyFieldProps) {
  const options = [{ value: EVERY_FAMILY, label: HUNTER_PETS_COPY.everyFamily }, ...families.map((each) => ({ value: each.slug, label: each.name }))];
  return (
    <ChoiceField
      label={HUNTER_PETS_COPY.familyLabel}
      onSelect={(slug) => onChange(slug || null)}
      options={options}
      value={family?.slug ?? EVERY_FAMILY}
    />
  );
}
