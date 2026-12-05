import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import { OptionSheet, PickerField } from "@platform/mobile";
import { useState } from "react";
import { EVERY_FAMILY_VALUE } from "../../../constants/wowHunterPets";
import { beastFamilyOptions } from "../../../utils/beastFilterChips";

interface FamilyFieldProps {
  families: readonly HunterFamily[];
  family: HunterFamily | null;
  onChange: (slug: string | null) => void;
}

/** Which family the abilities are narrowed to: a field that shows it and opens the others in a sheet. */
export default function FamilyField({ families, family, onChange }: FamilyFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <PickerField label={HUNTER_PETS_COPY.familyLabel} onPress={() => setIsOpen(true)} valueLabel={family?.name ?? HUNTER_PETS_COPY.everyFamily} />
      <OptionSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSelect={(slug) => {
          setIsOpen(false);
          onChange(slug || null);
        }}
        options={beastFamilyOptions(families)}
        title={HUNTER_PETS_COPY.familyLabel}
        value={family?.slug ?? EVERY_FAMILY_VALUE}
      />
    </>
  );
}
